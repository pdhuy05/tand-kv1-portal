# /gioi-thieu — cấu trúc thư mục

Trang giới thiệu Tòa án nhân dân Khu vực 1: một canvas WebGL cố định phía sau, chữ HTML thật phía trên, chia thành 7 chương.
Thư mục bắt đầu bằng `_` là thư mục riêng (Next.js không biến thành đường dẫn trang).

```
gioi-thieu/
├─ page.tsx · error.tsx · loading.tsx      Tệp của route (bắt buộc đặt ở đây)
├─ _core/        Logic và dữ liệu, KHÔNG có giao diện
│   ├─ chapters.ts   Danh mục 7 chương — nguồn duy nhất (thanh điều hướng, tiêu đề, cảnh 3D đều đọc từ đây)
│   ├─ env.ts        Nhận biết thiết bị: WebGL2, màn nhỏ, giảm chuyển động, trỏ chuột…
│   ├─ store.ts      Trạng thái chia sẻ giữa HTML và cảnh 3D (chương đang xem, cơ sở, giấy tờ đã tick…)
│   ├─ data.ts       Nhóm quận/phường và kiểm tra tính toàn vẹn dữ liệu
│   └─ south-data.ts Dữ liệu ranh giới 14 tỉnh, thành (bản đồ 3D chương Thẩm quyền)
├─ _ui/          Thành phần giao diện dùng chung nhiều chương
│   └─ ChapterNav · Icons · Spot · Tilt
├─ _scene/       Cảnh 3D nền toàn trang
│   └─ World.tsx (vòng đời canvas) · scene.ts (dựng cảnh Three.js)
├─ _chapters/    Mỗi chương một thư mục, đặt tên theo đúng id trong chapters.ts
│   ├─ 01-gioi-thieu/   Hero
│   ├─ 02-lich-su/      Timeline
│   ├─ 03-dia-ban/      Territory · TerritoryMap
│   ├─ 04-co-so/        Facilities
│   ├─ 05-to-chuc/      Organization
│   ├─ 06-tham-quyen/   Powers · SouthMap · south-scene.ts
│   └─ 07-ho-so/        Filing · filing.css
└─ _styles/      CSS của trang (xem thứ tự bên dưới)
```

## Quy ước
- **Thành phần React**: `PascalCase.tsx`. **Module thường**: `kebab-case.ts`.
- Nhập chéo thư mục dùng đường dẫn tuyệt đối `@/app/gioi-thieu/<thư-mục>/<tệp>`; cùng thư mục dùng `./tệp`.
- Dữ liệu chữ (nội dung hiển thị) nằm ở `src/config/gioi-thieu.ts`; thư mục này chỉ chứa cách trình bày.
- Chương mới: thêm vào `_core/chapters.ts`, tạo `_chapters/NN-<id>/`, thêm khối `<Chapter>` trong `page.tsx`, và (nếu cần) một tệp CSS trong `_styles/`.

## Thứ tự CSS (QUAN TRỌNG)
`_styles/index.ts` nhập các tệp theo đúng thứ tự số; khi cùng độ ưu tiên, quy tắc đứng sau thắng.
- `01–11`: kiểu gốc theo từng phần (nền, đầu trang, hero, khung chương, từng chương).
- `20–24`: lớp "hệ thống" ghi đè để cả trang dùng chung một khuôn (thẻ, nút, chữ, màu nhấn) và tinh chỉnh từng chương.
- `29-overrides.css`: ghi đè cuối cùng — chỉ thêm vào đây khi thật sự cần thắng thứ tự.
- `07-ho-so/filing.css` do `Filing.tsx` tự nhập (nằm trước `_styles`, vì mọi selector của nó đều bắt đầu bằng `.gt .gt-fj`).
- Đừng đổi thứ tự nhập mà không kiểm tra lại giao diện.
