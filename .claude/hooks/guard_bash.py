"""PreToolUse hook: บล็อกคำสั่ง shell ที่กระทบของจริง

ใช้ stdlib อย่างเดียว รันได้ทั้ง Windows, macOS และ Linux
exit 0 = ไม่ออกความเห็น, exit 2 = บล็อกพร้อมเหตุผลทาง stderr

shortcut: อ่านแค่ข้อความคำสั่ง ไม่เห็นคำสั่งที่อยู่ในไฟล์ script, ตัวแปร หรือ alias
ถ้าต้องกันจริงให้จำกัดที่ credential และ branch protection
"""

import json
import os
import re
import subprocess
import sys

KUBE_CONTEXT = "k3d-vlab-staging"
PROTECTED = {"main", "master"}
SHELLS = {"bash", "sh", "zsh", "dash", "powershell", "pwsh", "cmd", "eval", "iex", "invoke-expression"}
TERRAFORM = {"terraform", "tofu", "terragrunt"}
GUARDED = TERRAFORM | SHELLS | {"git", "kubectl", "ansible-playbook"}
WRAPPERS = {
    "sudo", "doas", "env", "command", "exec", "nohup", "time", "timeout", "nice", "stdbuf", "winpty",
    "xargs", "parallel", "watch", "wsl", "ssh", "k3s", "uv", "uvx", "pipx", "poetry", "start-process",
    "docker", "podman", "find",
}
KEYWORDS = {"if", "then", "elif", "else", "while", "until", "do", "return", "!", "{", "}"}
# คำสั่งที่รับชื่อเครื่องมือเป็นแค่ argument เช่น sudo apt install kubectl
NEUTRAL = {"apt", "apt-get", "brew", "dnf", "yum", "pip", "which", "chmod", "chown", "install", "mv", "cp", "rm", "ls"}
# $x = cmd, $env:X = cmd, [string]$x += cmd ของ PowerShell
PS_ASSIGN = re.compile(r"^(\[[^\]]*\])?\$[\w:.]+(\+?=(?P<rest>.*))?$", re.S)
# ใช้เฉพาะตอนที่แยกคำสั่งไม่ออก (เช่น quote ไม่ครบ)
FALLBACK = re.compile(
    r"\b(terraform|tofu|terragrunt)\b.*\b(apply|destroy)\b|\bansible-playbook\b|\bkubectl\b|\bgit\b.*\bpush\b",
    re.S,
)


class Parser:
    """แยกข้อความ shell เป็นรายการคำสั่งย่อย รวมคำสั่งใน $(...), backtick และ heredoc ที่ส่งเข้า shell"""

    def __init__(self, text, powershell=False):
        self.ps = powershell
        if powershell:
            text = re.sub(r"@(['\"])\r?\n.*?\r?\n\1@", " HERESTRING ", text, flags=re.S)
        self.text = text.replace("\r\n", "\n")
        self.commands = []
        self.piped = set()  # ลำดับของคำสั่งที่ส่ง output เข้าคำสั่งถัดไป
        self.escape = "`" if powershell else "\\"

    def parse(self):
        self._run(0, nested=False)
        return self.commands

    def _run(self, i, nested):
        text, n = self.text, len(self.text)
        words, word, depth, skip_next = [], None, 0, False
        heredocs = []

        def end_word():
            nonlocal word, skip_next
            if word is not None:
                if skip_next:
                    skip_next = False
                else:
                    words.append(word)
            word = None

        def end_command():
            nonlocal words, skip_next
            end_word()
            skip_next = False
            if words:
                self.commands.append(words)
            words = []

        while i < n:
            c = text[i]
            if c == self.escape:
                if i + 1 < n and text[i + 1] != "\n":
                    word = (word or "") + text[i + 1]
                i += 2
            elif c == "'":
                end = text.index("'", i + 1)
                word = (word or "") + text[i + 1:end]
                i = end + 1
            elif c == '"':
                part, i = self._double_quoted(i + 1)
                word = (word or "") + part
            elif text.startswith("$(", i) or (not self.ps and text[i:i + 2] in ("<(", ">(")):
                i = self._run(i + 2, nested=True)
                word = (word or "") + "$()"
            elif c == "`":
                i = self._backtick(i)
                word = (word or "") + "$()"
            elif c == "#" and word is None:
                while i < n and text[i] != "\n":
                    i += 1
            elif not self.ps and text.startswith("<<", i) and not text.startswith("<<<", i):
                match = re.compile(r"<<-?\s*(['\"]?)([\w.-]+)\1").match(text, i)
                if not match:
                    raise ValueError("heredoc")
                end_word()
                heredocs.append((match.group(2), len(self.commands)))
                i = match.end()
            elif c in "<>" or (c == "&" and text[i + 1:i + 2] == ">"):
                if word is not None and word.isdigit():
                    word = None
                end_word()
                skip_next = not text.startswith("<<<", i)  # here-string เป็นข้อมูลที่ต้องตรวจ ไม่ใช่ชื่อไฟล์
                while i < n and text[i] in "<>&|":
                    i += 1
            elif c == "\n":
                end_command()
                i += 1
                line_end = len(self.commands)
                for tag, start in heredocs:
                    i = self._heredoc(i, tag, self.commands[start:line_end])
                heredocs = []
            elif c == ")" and nested and depth == 0:
                end_command()
                return i + 1
            elif c in ";|&()" or (self.ps and c in "{}"):
                depth += {"(": 1, ")": -1}.get(c, 0)
                end_command()
                if c == "|" and "|" not in (text[i - 1:i], text[i + 1:i + 2]):
                    self.piped.add(len(self.commands) - 1)
                i += 1
            elif c.isspace():
                end_word()
                i += 1
            else:
                word = (word or "") + c
                i += 1
        if nested:
            raise ValueError("unclosed $(")
        end_command()
        return i

    def _double_quoted(self, i):
        text, out = self.text, ""
        while True:
            if i >= len(text):
                raise ValueError("unclosed quote")
            c = text[i]
            if c == '"':
                return out, i + 1
            if c == self.escape:
                following = text[i + 1:i + 2]
                # bash เก็บ backslash ไว้ถ้าตัวถัดไปไม่ใช่อักขระพิเศษ (สำคัญกับ path ของ Windows)
                if not self.ps and following not in ('"', "\\", "$", "`", "\n"):
                    out += c
                out += following if following != "\n" else ""
                i += 2
            elif text.startswith("$(", i):
                i = self._run(i + 2, nested=True)
                out += "$()"
            elif c == "`":
                i = self._backtick(i)
                out += "$()"
            else:
                out += c
                i += 1

    def _backtick(self, i):
        end = self.text.index("`", i + 1)
        self.commands += Parser(self.text[i + 1:end]).parse()
        return end + 1

    def _heredoc(self, i, tag, owners):
        body = []
        while i < len(self.text):
            end = self.text.find("\n", i)
            end = len(self.text) if end < 0 else end
            line = self.text[i:end]
            i = end + 1
            if line.strip() == tag:
                break
            body.append(line)
        if any(name_of(w) in SHELLS | {"ssh", "wsl"} for words in owners for w in words):
            self.commands += Parser("\n".join(body)).parse()
        return min(i, len(self.text))


def name_of(word):
    base = re.split(r"[\\/]", word)[-1].lower()
    base = base.split(":")[0]
    return base[:-4] if base.endswith(".exe") else base


def positional(args, with_value=()):
    """ตัด option ออก เหลือเฉพาะ argument ตามตำแหน่ง"""
    out, skip = [], False
    for arg in args:
        if skip:
            skip = False
        elif arg in with_value:
            skip = True
        elif not arg.startswith("-"):
            out.append(arg)
    return out


class Guard:
    def __init__(self, cwd):
        self.cwd = cwd
        self.switched = None  # คำสั่ง switch/checkout ก่อนหน้าในบรรทัดเดียวกัน: (branch ปลายทาง, เชื่อได้ไหม)

    def check(self, text, powershell=False):
        try:
            parser = Parser(text, powershell)
            commands = parser.parse()
        except (ValueError, IndexError):
            if FALLBACK.search(text):
                return "แยกคำสั่งนี้ไม่ออกและมีคำสั่งที่ต้องตรวจ ให้เขียนใหม่เป็นคำสั่งเดี่ยวๆ"
            return None
        for i, words in enumerate(commands):
            reason = self.check_words(words)
            # echo "คำสั่ง" | bash
            if not reason and i in parser.piped and name_of(words[0]) in ("echo", "printf"):
                if any(name_of(w) in SHELLS for target in commands[i + 1:i + 2] for w in target):
                    reason = self.check(re.sub(r"^(-\w+ )+", "", " ".join(words[1:])).replace("\\n", "\n"))
            if reason:
                return reason
        return None

    def check_words(self, words):
        while words and (words[0] in KEYWORDS or re.match(r"^\w+=", words[0])):
            words = words[1:]
        match = PS_ASSIGN.match(words[0]) if words else None
        if match and match["rest"] is not None:
            words = [match["rest"], *words[1:]] if match["rest"] else words[1:]
        elif match and words[1:2] in (["="], ["+="]):
            words = words[2:]
        if not words:
            return None
        name, args = name_of(words[0]), words[1:]

        if name in WRAPPERS:
            return self.wrapper(name, args)
        if name in SHELLS:
            return self.shell(name, args)
        if name in ("cd", "pushd", "set-location", "sl"):
            target = positional(args)
            if target:
                self.cwd = os.path.join(self.cwd, native_path(target[0]))
        elif name == "git":
            return self.git(args)
        elif name in TERRAFORM:
            if {"apply", "destroy"} & set(positional(args)[:2]):
                return "ห้าม terraform apply/destroy ใช้ terraform fmt -check และ validate แทน"
        elif name == "ansible-playbook":
            if "--syntax-check" not in args and args not in (["--version"], ["--help"]):
                return "ansible-playbook ใช้ได้เฉพาะเมื่อมี --syntax-check"
        elif name == "kubectl":
            return self.kubectl(args)
        return None

    def wrapper(self, name, args):
        if name == "command" and args[:1] in (["-v"], ["-V"]):
            return None
        if name in ("docker", "podman") and not {"run", "exec"} & set(args):
            return None
        if name == "find":
            starts = [i for i, a in enumerate(args) if a in ("-exec", "-execdir", "-ok", "-okdir")]
            return self.check_words(args[starts[0] + 1:]) if starts else None
        if name == "start-process":
            args = [part for arg in args for part in re.split(r"[,\s]+", arg) if part]
        for i, arg in enumerate(args):
            # sudo apt install kubectl: คำสั่งทั่วไปมาก่อน ชื่อเครื่องมือจึงเป็นแค่ argument
            if name_of(arg) in NEUTRAL and name not in ("docker", "podman"):
                return None
            if name_of(arg) in GUARDED | WRAPPERS:
                reason = self.check_words(args[i:])
                # docker run -v x:/terraform ชื่อ path อาจซ้ำกับชื่อเครื่องมือ จึงต้องดูต่อจนจบ
                if reason or name not in ("docker", "podman"):
                    return reason
            if re.search(r"\s", arg):  # เช่น ssh host "kubectl get pods"
                reason = self.check(arg)
                if reason:
                    return reason
        return None

    def shell(self, name, args):
        for arg in args:
            if re.search(r"\s", arg):
                reason = self.check(arg, name in ("powershell", "pwsh", "iex", "invoke-expression"))
                if reason:
                    return reason
        # powershell -Command kubectl ..., cmd /c kubectl ..., eval kubectl ...
        for i, arg in enumerate(args):
            if name_of(arg) in GUARDED:
                return self.check_words(args[i:])
        return None

    def kubectl(self, args):
        if "--" in args:
            args = args[:args.index("--")]
        contexts = []
        for i, arg in enumerate(args):
            flag, _, value = arg.partition("=")
            if flag == "--context":
                contexts.append(value or "".join(args[i + 1:i + 2]))
            elif flag in ("--server", "--cluster") or (arg.startswith("-s") and not arg.startswith("--")):
                return "ห้ามใช้ --server หรือ --cluster กับ kubectl เพราะเปลี่ยนปลายทางของ context ได้"
        if not contexts or set(contexts) != {KUBE_CONTEXT}:
            return f"kubectl ต้องระบุ --context {KUBE_CONTEXT} ทุกครั้ง"
        return None

    def git(self, args):
        cwd = self.cwd
        while args and args[0].startswith("-"):
            if args[0] in ("-C", "-c", "--git-dir", "--work-tree", "--namespace"):
                if args[0] == "-C" and len(args) > 1:
                    cwd = os.path.join(cwd, native_path(args[1]))
                args = args[2:]
            else:
                args = args[1:]
        if not args:
            return None
        if args[0] in ("switch", "checkout"):
            if "--" not in args and len(args) > 1:
                creating = [i for i, a in enumerate(args) if a in ("-c", "-C", "-b", "-B", "--create")]
                target = args[creating[0] + 1:creating[0] + 2] if creating else positional(args[1:])[:1]
                if not creating and target and any(re.match(r"(-t|--track)", a) for a in args):
                    target = [target[0].split("/", 1)[-1]]  # สร้าง branch ชื่อเดียวกับฝั่ง remote
                # checkout <ไฟล์> ไม่ได้ย้าย branch จึงต้องดู branch ปัจจุบันด้วย
                self.switched = (target[0] if target else None, bool(creating) or args[0] == "switch")
            return None
        if args[0] != "push":
            return None

        args = args[1:]
        for arg in args:
            if arg.startswith("--force") or arg == "--mirror" or re.match(r"^-[a-zA-Z]*f", arg):
                return "ห้าม force push"
            if arg in ("--all", "--branches"):
                return "ห้าม push ทุก branch พร้อมกัน เพราะรวม main ด้วย"
        refs = positional(args, ("-o", "--push-option", "--receive-pack", "--exec", "--repo"))[1:]
        if any(ref.startswith("+") for ref in refs):
            return "ห้าม force push (refspec ขึ้นต้นด้วย +)"
        current_needed = not refs and "--tags" not in args
        for ref in refs:
            target = re.sub(r"^(refs/)?heads/", "", ref.split(":")[-1])
            if target in PROTECTED or "*" in target or ref == ":":
                return "ห้าม push เข้า main ให้ push branch ของงานแล้วเปิด PR"
            if target in ("HEAD", "@") or "$" in target:
                current_needed = True
        if current_needed:
            return self.current_branch(cwd)
        return None

    def current_branch(self, cwd):
        target, trusted = self.switched or ("", False)
        if target is None:  # เช่น git switch -
            names = []
        else:
            names = [target] if trusted else [*filter(None, [target]), *git_branches(cwd)]
        if not names:
            return "หา branch ปัจจุบันไม่ได้ ให้ระบุปลายทางตรงๆ เช่น git push origin <branch>"
        if any(name in PROTECTED for name in names):
            return "push นี้อาจเข้า main ให้ระบุ branch ของงานตรงๆ เช่น git push origin <branch>"
        return None


def native_path(path):
    """แปลง /c/... ของ Git Bash เป็น c:/... บน Windows"""
    if os.name == "nt":
        return re.sub(r"^/([a-zA-Z])(?=/|$)", r"\1:", path)
    return os.path.expanduser(path)


def git_branches(cwd):
    """branch ปัจจุบัน และปลายทางของ git push ถ้าตั้งไว้"""
    names = []
    for ref in ("HEAD", "@{push}"):
        try:
            result = subprocess.run(
                ["git", "rev-parse", "--abbrev-ref", ref],
                cwd=cwd, capture_output=True, text=True, timeout=10,
            )
        except (OSError, subprocess.SubprocessError):
            continue
        if result.returncode == 0:
            name = result.stdout.strip()
            names.append(name.split("/", 1)[-1] if ref == "@{push}" else name)
    return names


def main():
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8"))
        command = data["tool_input"]["command"]
        reason = Guard(data.get("cwd") or os.getcwd()).check(command, data.get("tool_name") == "PowerShell")
    except Exception as error:  # hook พังต้องบล็อก ไม่ใช่ปล่อยผ่าน
        reason = f"hook ตรวจคำสั่งไม่สำเร็จ: {type(error).__name__}"
    if reason:
        sys.stderr.buffer.write(f"[guard_bash] {reason}\n".encode("utf-8"))
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
