import PersonQr from "@/components/PersonQr";
import type { Form } from "@/lib/boards";

/* Bảng "Biểu mẫu tố tụng": mỗi thẻ một loại đơn, quét mã QR để xem và tải. */
export default function FormBoard({ forms, intro, outro }: { forms: Form[]; intro?: string; outro?: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1.6vh] overflow-y-auto">
      {intro && <p className="shrink-0 text-balance text-center text-[clamp(15px,min(1.4vw,2.6vh),28px)] font-extrabold uppercase leading-tight text-[#ffd23f]">{intro}</p>}
      {/* Hai hàng chia đều chiều cao còn lại; mã QR tự co theo chỗ trống nên không bị cuộn */}
      <ul className="grid min-h-0 flex-1 auto-rows-[minmax(220px,1fr)] gap-[min(1.1vw,1.8vh)] md:grid-cols-2 xl:grid-cols-3">
        {forms.map((f, i) => (
          <li key={i} className="flex min-h-0 flex-col bg-white text-[#14213d]">
            <h3 className="flex min-h-[6.5vh] shrink-0 items-center justify-center text-balance bg-[#14213d] px-[1vw] py-[.7vh] text-center text-[clamp(15px,min(1.2vw,2.3vh),24px)] font-extrabold leading-snug text-white">{f.title}</h3>
            <div className="min-h-0 flex-1 p-[1.2vh]">
              <div style={{ containerType: "size" }} className="flex h-full items-center justify-center">
                <div className="h-[min(100cqh,100cqw,230px)] w-[min(100cqh,100cqw,230px)] border-2 border-[#14213d]">
                  {f.link?.trim()
                    ? <PersonQr value={f.link.trim()} label={`Mã QR tải ${f.title}`} />
                    : <span className="flex h-full items-center justify-center text-sm text-neutral-500">Chưa có mã</span>}
                </div>
              </div>
            </div>
            {/* Luôn chừa chỗ cho 2 dòng ghi chú để mã QR ở mọi thẻ bằng nhau và thẳng hàng */}
            <p className="flex min-h-[5.6vh] shrink-0 items-start justify-center text-balance px-[1vw] pb-[.6vh] text-center text-[clamp(12px,min(.9vw,1.7vh),18px)] font-semibold leading-snug">{f.note}</p>
          </li>
        ))}
      </ul>
      {outro && <p className="shrink-0 text-balance text-center text-[clamp(13px,min(1vw,1.9vh),20px)] font-bold">{outro}</p>}
    </div>
  );
}