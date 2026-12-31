import type { Area } from "@/lib/boards";

/* Trang "Thẩm quyền" của bảng Thông tin Tòa án (chỉ để xem). Nền theo "Màu nền" quản trị chọn (InfoBoards lo).
   Trình bày ba cột dọc, góc vuông, đứng yên để dễ tra cứu. */

/** "Vụ việc phá sản (9 tỉnh, thành phố)" → tên "Vụ việc phá sản", đơn vị "tỉnh, thành phố". Con số đếm từ danh sách. */
const heading = (title: string) => {
  const m = title.match(/^(.*?)\s*\(\s*\d+\s+([^)]+)\)\s*$/);
  return m ? { name: m[1], unit: m[2] } : { name: title, unit: "địa bàn" };
};

export default function AreaBoard({ areas, outro }: { areas: Area[]; outro?: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[2vh] overflow-y-auto">
      {/* Ba cột đứng cạnh nhau, mỗi cột là một loại thẩm quyền */}
      <div className="grid flex-1 shrink-0 gap-[1.4vw] lg:auto-cols-fr lg:grid-flow-col">
        {areas.map((a, i) => {
          const items = a.items.split(",").map((x) => x.trim()).filter(Boolean);
          const { name, unit } = heading(a.title);
          return (
            <section key={i} className="flex flex-col bg-white text-[#14213d]">
              <header className="flex min-h-[16vh] flex-col items-center justify-center gap-[1vh] bg-[#14213d] px-[1.2vw] py-[1.6vh] text-center text-white">
                <p className="font-black leading-none text-[#ffd814]">
                  <span className="text-[clamp(34px,min(3.6vw,6.5vh),76px)] tabular-nums">{items.length}</span>
                  <span className="ml-2 text-[clamp(15px,min(1.2vw,2.3vh),24px)]">{unit}</span>
                </p>
                <h3 className="text-balance text-[clamp(15px,min(1.15vw,2.3vh),24px)] font-extrabold leading-snug">{name}</h3>
              </header>
              {/* Xếp tên theo cột dọc, đọc từ trên xuống */}
              <ul
                style={{ gridTemplateRows: `repeat(${Math.max(7, Math.ceil(items.length / 2))}, minmax(min-content, 1fr))` }}
                className="grid flex-1 grid-flow-col grid-cols-2 gap-x-[1.4vw] px-[1.4vw] py-[1vh]"
              >
                {items.map((x, j) => (
                  <li key={j} className="flex min-h-[36px] items-center border-b border-[#e1e5ee] text-[clamp(16px,min(1.25vw,2.5vh),26px)] font-bold leading-tight">
                    {x}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {outro && <p className="shrink-0 text-balance text-center text-[clamp(14px,min(1.1vw,2.1vh),22px)] font-bold">{outro}</p>}
    </div>
  );
}