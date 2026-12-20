/**
 * navigator.clipboard ใช้ได้เฉพาะ https / localhost แต่เว็บบน VM เปิดผ่าน http://<Tailscale IP>
 * จึงคัดลอกผ่าน textarea ที่ซ่อนไว้แทน คืน false ถ้าเบราว์เซอร์ไม่ยอม จะได้ไม่ขึ้น "Copied" หลอก
 */
export function copyText(text: string): boolean {
  const box = document.createElement('textarea');
  box.value = text;
  box.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(box);
  box.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    box.remove();
  }
}
