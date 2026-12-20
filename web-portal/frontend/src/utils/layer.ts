/** ชั้นที่วางซ้อนกันในหน้าเดียว: ชั้นที่ซ่อนอยู่ต้องกดไม่ได้และ screen reader ไม่อ่าน (คู่กับ layers.module.css) */
export const layer = (on: boolean) => ({ 'data-on': on, 'aria-hidden': !on, inert: !on });
