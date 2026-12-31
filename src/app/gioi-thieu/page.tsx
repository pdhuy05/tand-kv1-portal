import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import ScrollEffects from "@/components/ScrollEffects";
import { intro, sites, timeline, leaders, powers, special, filing } from "@/config/gioi-thieu";
import { CHAPTERS, chapterIndex, chapterLabel, chapterNo, type ChapterId } from "./_core/chapters";
import { checkIntegrity, groups, oldDistricts, wardCount } from "./_core/data";
import World from "./_scene/World";
import Hero from "./_chapters/01-gioi-thieu/Hero";
import Spot from "./_ui/Spot";
import ChapterNav, { NextChapter } from "./_ui/ChapterNav";
import Timeline from "./_chapters/02-lich-su/Timeline";
import Territory from "./_chapters/03-dia-ban/Territory";
import Facilities from "./_chapters/04-co-so/Facilities";
import Organization from "./_chapters/05-to-chuc/Organization";
import { PowerTabs, SpecialLists } from "./_chapters/06-tham-quyen/Powers";
import FilingGuide from "./_chapters/07-ho-so/Filing";
import "./_styles";

export const metadata: Metadata = {
  title: "Giới thiệu",
  description: intro.lead,
};

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** Khuôn chương duy nhất: nhãn (số + tên) → tiêu đề trượt từng từ → câu dẫn. Số và tên lấy từ danh mục chương. */
function Head({ id, title, lead }: { id: ChapterId; title: string; lead?: string }) {
  return (
    <header className="gt-head">
      <p data-reveal="rule" className="gt-head__no"><b>{chapterNo(id)}</b><span>{chapterLabel(id)}</span></p>
      <h2 className="gt-head__title" aria-label={title}>
        {title.split(" ").map((w, i) => (
          <span key={i}>{i > 0 && " "}<span aria-hidden className="mask-word" data-reveal="mask" style={d(80 + i * 70)}><span>{w}</span></span></span>
        ))}
      </h2>
      {lead && <p data-reveal="up" style={d(260)} className="gt-head__lead">{lead}</p>}
    </header>
  );
}

/** Một chương: id, thứ tự cảnh 3D (data-chapter) và lớp dùng chung đều sinh từ danh mục; chương có "Tiếp theo" ở cuối. */
function Chapter({ id, mod, wide = true, next = true, children }: { id: ChapterId; mod: string; wide?: boolean; next?: boolean; children: ReactNode }) {
  return (
    <section id={id} data-chapter={chapterIndex(id)} className={`gt-ch gt-ch--${mod}`}>
      {wide ? <div className="gt-wrap">{children}{next && <NextChapter from={id} />}</div> : children}
    </section>
  );
}

export default function GioiThieuPage() {
  if (process.env.NODE_ENV !== "production") for (const m of checkIntegrity()) console.warn(`[gioi-thieu] ${m}`);

  const slogan = (intro as { slogan?: string }).slogan; // chưa có khẩu hiệu chính thức trong nội dung → không hiển thị
  const counts = { milestones: timeline.length, deputies: leaders.deputies.length, courts: leaders.courts.length, ways: filing.ways.length, docs: filing.docs.length, sites: sites.length };

  return (
    <World counts={counts}>
      <ScrollEffects />
      <Spot />
      <ChapterNav />

      {/* 01 — Giới thiệu: công trình + giới thiệu chung + số liệu */}
      <Hero kicker={intro.kicker} title={intro.title} sub={intro.sub} lead={intro.lead} stats={intro.stats} slogan={slogan} />

      {/* 02 — Lịch sử (khung riêng: dải ghim cuộn toàn màn hình) */}
      <Chapter id="lich-su" mod="tl" wide={false}>
        <Timeline items={timeline} head={<Head id="lich-su" title="Lịch sử thành lập" />} foot={<NextChapter from="lich-su" />} />
      </Chapter>

      {/* 03 — Địa bàn */}
      <Chapter id="dia-ban" mod="terr">
        <Head id="dia-ban" title="Địa bàn phụ trách"
          lead={`Thẩm quyền theo lãnh thổ đối với ${wardCount} phường sau sáp nhập, thuộc địa bàn ${oldDistricts} (Nghị quyết 81/2025/UBTVQH15).`} />
        <Territory groups={groups} />
      </Chapter>

      {/* 04 — Cơ sở */}
      <Chapter id="co-so" mod="fac">
        <Head id="co-so" title="Địa chỉ & liên hệ" />
        <Facilities sites={sites} />
      </Chapter>

      {/* 05 — Tổ chức */}
      <Chapter id="to-chuc" mod="org">
        <Head id="to-chuc" title="Cơ cấu tổ chức" />
        <Organization leaders={leaders} />
      </Chapter>

      {/* 06 — Thẩm quyền */}
      <Chapter id="tham-quyen" mod="pow">
        <Head id="tham-quyen" title="Chức năng & thẩm quyền" />
        <PowerTabs items={powers} />
        <div className="gt-sp">
          <p data-reveal="up" className="gt-eyebrow">Thẩm quyền đặc biệt · Phá sản & Sở hữu trí tuệ</p>
          <h3 data-reveal="up" style={d(60)} className="gt-sp__title">Tầm với vượt xa <em>{wardCount} phường</em></h3>
          <p data-reveal="up" style={d(120)} className="gt-sp__note">{special.note}</p>
          <SpecialLists bankruptcy={special.bankruptcy} ip={special.ip} />
        </div>
      </Chapter>

      {/* 07 — Nộp hồ sơ (chương cuối, không có "Tiếp theo") */}
      <Chapter id="ho-so" mod="fil" next={false}>
        <Head id="ho-so" title="Hướng dẫn nộp hồ sơ" />
        <FilingGuide filing={filing} contact={{ addr: sites[0].addr, phone: sites[0].phone, note: sites[0].note }} />
      </Chapter>
    </World>
  );
}