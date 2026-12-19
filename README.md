# Exiled Exchange 2 Thai patch

แพตช์ตัวอ่านม็อดภาษาไทยสำหรับ Exiled Exchange 2 v1.0.104 บน Windows

สคริปต์เพิ่มรูปแบบสำหรับข้อความสกิลที่มีแท็กขนาดตัวอักษรและค่าม็อดที่มีเครื่องหมายบวก ข้ามรูปแบบที่ชนกับม็อดอื่น เพิ่มชื่อไทยของ Shrapnel Trap และสร้างดัชนีภาษาไทยใหม่ด้วยรูปแบบของ EE2

## สร้างแพตช์

ใช้ Python 3 และไฟล์ app.asar เดิมจาก [EE2 v1.0.104](https://github.com/Kvan7/Exiled-Exchange-2/releases/tag/v1.0.104)

    python patch_th.py path/to/stock/app.asar app-th-patched.asar

สคริปต์ตรวจดัชนีเดิม ตรวจข้อมูลที่บรรจุในไฟล์ผลลัพธ์ และเขียนรายงาน app-th-patched.audit.json ควรทดสอบอีกครั้งก่อนใช้กับ EE2 รุ่นอื่น

## ติดตั้งและย้อนกลับ

1. ปิด Exiled Exchange 2 จากไอคอนถาดระบบ
2. สำรองไฟล์ app.asar จาก %LOCALAPPDATA%\Programs\Exiled Exchange 2\resources
3. คัดลอก app-th-patched.asar ไปแทน app.asar แล้วเปิดโปรแกรมใหม่

หากต้องการย้อนกลับ ให้ปิดโปรแกรมและคืนไฟล์สำรอง การอัปเดต EE2 อาจเขียนทับแพตช์นี้

## ตัวกรองแนะนำ (ทดลอง)

ดู [วิธีบิลด์และแผนตรวจรับ](TRADE-PRESETS.md) สำหรับแพตช์ซอร์ส EE2 v1.0.104
