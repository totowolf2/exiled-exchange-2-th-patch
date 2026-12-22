# Exiled Exchange 2 TH

โปรแกรมเช็กราคา Path of Exile 2 สำหรับ Windows x64 พัฒนาต่อจาก Exiled Exchange 2 v1.0.104 โดยรวมตัวอ่านม็อดภาษาไทย ตัวกรองแนะนำตามหมวดอุปกรณ์ และคำแนะนำคราฟต์ที่อิงประกาศเทียบใน overlay

## ติดตั้งและเช็กราคา

1. เข้า [GitHub Releases](https://github.com/totowolf2/exiled-exchange-2-th-patch/releases/latest) ด้วยบัญชีที่เข้าถึง repo นี้ แล้วดาวน์โหลดไฟล์ `Exiled-Exchange-2-TH-Setup-1.0.104-x64.exe`
2. ปิด EE2 ที่ใช้อยู่จากไอคอนถาดระบบก่อนเปิด **Exiled Exchange 2 TH** เพื่อให้คีย์ลัดทำงานกับแอปเดียว ตัวติดตั้งรุ่น TH ใช้ชื่อและโฟลเดอร์การตั้งค่าของตัวเอง โดยภาษาไทยเป็นค่าเริ่มต้น
3. เปิด PoE2 แบบ Windowed หรือ Borderless แล้วชี้เมาส์ที่ไอเท็มและกด **Ctrl+D** หากต้องเปลี่ยนลีก ภาษา หรือคีย์ลัด ให้กด **Shift+Space** แล้วเปิดรูปเฟืองใน overlay
4. ตัวกรองแนะนำเปิดให้อัตโนมัติ ปรับเงื่อนไขแล้วกด **Search** เพื่อค้นใหม่ ราคาประกาศแสดงใน overlay และปุ่ม **Trade** เปิดคำค้นเดียวกันบนเว็บ

ไฟล์ติดตั้งของ repo ยังไม่มีลายเซ็นดิจิทัล ตรวจ SHA-256 เทียบกับไฟล์ใน Release ได้ด้วย `Get-FileHash .\Exiled-Exchange-2-TH-Setup-1.0.104-x64.exe -Algorithm SHA256` ดาวน์โหลดรุ่น TH ถัดไปจากหน้า Releases เมื่อมีอัปเดต

คำแนะนำคราฟต์จะแสดงเมื่อมีประกาศเทียบเพียงพอ ส่วนต่างที่แสดงอิงราคาตั้งขายก่อนหักต้นทุนคราฟต์ ดู [เงื่อนไขตัวกรองและคำแนะนำ](TRADE-PRESETS.md)

## บิลด์จากซอร์ส

ใช้ Windows x64, Git และ Node.js 24 พร้อม npm แล้วรันจากรากของ repo ใน PowerShell

```powershell
git clone https://github.com/totowolf2/exiled-exchange-2-th-patch.git
cd exiled-exchange-2-th-patch
.\build-windows.ps1
```

สคริปต์ลง dependencies ตาม lockfile รันชุดทดสอบ และสร้างตัวติดตั้งใน `main/dist/` ตัวบิลด์สร้างดัชนีจากข้อมูลภาษาไทยใน `renderer/public/data/th/`

- `main/` เป็นโปรแกรม Electron สำหรับ Windows และการเชื่อมต่อกับ overlay
- `renderer/` เป็น overlay ตัวอ่านไอเท็ม และส่วนเช็กราคา
- `ipc/` เป็นสัญญาข้อมูลระหว่าง Electron กับ overlay
- `dataParser/` เป็นเครื่องมือสำหรับเตรียมข้อมูลเกมและภาษา

ต้นฉบับ [Exiled Exchange 2 v1.0.104](https://github.com/Kvan7/Exiled-Exchange-2/releases/tag/v1.0.104) ใช้สัญญาอนุญาต [MIT](LICENSE) และมี [README ของโครงการต้นฉบับ](UPSTREAM.md)
