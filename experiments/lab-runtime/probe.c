/* ดูว่า container แตะอะไรของ kernel ได้บ้าง ไม่โจมตี ไม่เปลี่ยนอะไรในเครื่อง
   build: gcc -static -O1 -o probe probe.c    ผลเป็น "ชื่อ ค่า" บรรทัดละข้อ */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <sched.h>
#include <stdio.h>
#include <string.h>
#include <sys/klog.h>
#include <sys/mount.h>
#include <sys/socket.h>
#include <sys/syscall.h>
#include <sys/utsname.h>
#include <sys/wait.h>
#include <unistd.h>

/* ลองใน process ลูก กันผลค้าง คืน 1 = ทำได้ */
static int try(int (*f)(void)) {
    pid_t p = fork();
    if (!p) { alarm(2); _exit(f() ? 0 : 1); }
    int st; waitpid(p, &st, 0);
    return WIFEXITED(st) && WEXITSTATUS(st) == 0;
}
static int userns(void) { return unshare(CLONE_NEWUSER) == 0; }
static int mnt(void) { return unshare(CLONE_NEWNS) == 0 && mount("none", "/mnt", "tmpfs", 0, 0) == 0; }
static int mnt_userns(void) { return unshare(CLONE_NEWUSER | CLONE_NEWNS) == 0 && mount("none", "/mnt", "tmpfs", 0, 0) == 0; }
static int uffd(void) { return syscall(SYS_userfaultfd, 0) >= 0; }
static int uring(void) { char b[256] = {0}; return syscall(SYS_io_uring_setup, 1, b) >= 0; }
static int keys(void) { return syscall(SYS_keyctl, 0, -3, 1) >= 0; }
static int bpf(void) { unsigned a[32] = {2, 4, 4, 1}; return syscall(SYS_bpf, 0, a, sizeof a) >= 0; }
static int perf(void) { char a[128] = {0}; unsigned *u = (unsigned *)a; u[0] = 1; u[1] = 128; return syscall(SYS_perf_event_open, a, 0, -1, -1, 0) >= 0; }
static int alg(void) { return socket(38, SOCK_SEQPACKET, 0) >= 0; }
static int packet(void) { return socket(17, SOCK_RAW, 0) >= 0; }
static int klog(void) { char b[64]; return klogctl(3, b, sizeof b) > 0; }
static int kallsyms(void) {
    FILE *f = fopen("/proc/kallsyms", "r"); unsigned long a = 0;
    for (int i = 0; f && i < 50 && !a; i++) if (fscanf(f, "%lx%*[^\n]", &a) != 1) break;
    return a != 0;
}

/* เรียกด้วยค่าที่ผิดแน่นอน: ENOSYS / EPERM = ถูกกันก่อน อย่างอื่น = มีโค้ดรับเรื่อง */
static int reachable(void) {
    static const int skip[] = {SYS_exit, SYS_exit_group, SYS_fork, SYS_vfork, SYS_clone, SYS_clone3, SYS_rt_sigreturn, SYS_pause,
        SYS_reboot, SYS_kill, SYS_tkill, SYS_tgkill, SYS_sync, SYS_syncfs, SYS_vhangup, SYS_acct, SYS_swapoff, SYS_swapon, SYS_kexec_load,
        SYS_kexec_file_load, SYS_init_module, SYS_finit_module, SYS_delete_module, SYS_pivot_root, SYS_umount2, SYS_setsid, SYS_ptrace};
    int n = 0;
    for (int nr = 0; nr <= 461; nr++) {
        if (nr > 334 && nr < 424) continue;
        int s = 0;
        for (unsigned i = 0; i < sizeof skip / sizeof *skip; i++) s |= skip[i] == nr;
        if (s) continue;
        pid_t p = fork();
        if (!p) { alarm(1); long r = syscall(nr, -1L, -1L, -1L, -1L, -1L, -1L); _exit(r < 0 && (errno == ENOSYS || errno == EPERM)); }
        int st; waitpid(p, &st, 0);
        n += !(WIFEXITED(st) && WEXITSTATUS(st) == 1);
    }
    return n;
}

int main(void) {
    struct utsname u; uname(&u); setvbuf(stdout, 0, _IONBF, 0);
    printf("kernel_seen %s\n", u.release);
    printf("k8s_token %d\n", access("/var/run/secrets/kubernetes.io/serviceaccount/token", R_OK) == 0);
    struct { const char *n; int (*f)(void); } t[] = {{"new_userns", userns}, {"mount", mnt}, {"mount_in_userns", mnt_userns},
        {"userfaultfd", uffd}, {"io_uring", uring}, {"keyctl", keys}, {"bpf", bpf}, {"perf_event", perf}, {"af_alg", alg},
        {"raw_packet", packet}, {"kernel_log", klog}, {"kernel_addresses", kallsyms}};
    for (unsigned i = 0; i < sizeof t / sizeof *t; i++) printf("%s %d\n", t[i].n, try(t[i].f));
    printf("syscalls_answered %d\n", reachable());
}
