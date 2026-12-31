/**
 * Bảng kiểu của trang /gioi-thieu — NHẬP THEO ĐÚNG THỨ TỰ DƯỚI ĐÂY (quy tắc đứng sau thắng khi cùng độ ưu tiên).
 *  · 01–11: kiểu gốc theo từng phần (nền, đầu trang, từng chương).
 *  · 20–24: lớp "hệ thống" ghi đè để cả trang dùng chung một khuôn (thẻ, nút, chữ, màu nhấn) + tinh chỉnh từng chương.
 *  · 29: ghi đè cuối cùng.
 * CSS riêng của chương 07 (filing.css) nằm cạnh Filing.tsx và được Filing.tsx tự nhập.
 */
import "./01-base.css";
import "./02-header.css";
import "./03-hero.css";
import "./04-chapter-frame.css";
import "./05-timeline.css";
import "./06-territory.css";
import "./07-facilities.css";
import "./08-organization.css";
import "./09-powers.css";
import "./10-filing-stage.css";
import "./11-compat.css";
import "./20-system-base.css";
import "./21-system-territory-map.css";
import "./22-system-responsive.css";
import "./23-system-facilities.css";
import "./24-system-history-org.css";
import "./29-overrides.css";
