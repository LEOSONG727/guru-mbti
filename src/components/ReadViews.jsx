// ─────────────────────────────────────────────────────────────
// v28 읽을거리 화면: /read (목록) · /read/<slug> (글)
//   본문은 src/data/articles/bodies.js 의 블록. 검색용 HTML(render.js)과 같은 내용을 그린다.
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { ArticleRow } from './ReadCards.jsx';
import { ShareChip } from './ShareBar.jsx';
import { Icon } from './ui.jsx';
import { ARTICLES, READ_PATH, articlePath, findArticle } from '../data/articles/index.js';
import { ARTICLE_BODIES } from '../data/articles/bodies.js';
import { ARTICLE_BYLINE, ARTICLE_NOTE, articleDate, isExternal, nextArticles, parseInline } from '../lib/articles.js';
import { CONTACT_EMAIL } from '../lib/site.js';

const WRAP = 'w-full max-w-[760px] mx-auto px-4 py-6 md:py-10 space-y-5';
const LINK = 'font-bold text-zinc-900 underline decoration-arcade-rose decoration-2 underline-offset-[3px] hover:bg-[#FEF3C7]';

function Inline({ text }) {
  return parseInline(text).map((t, i) => {
    if (t.bold) return <b key={i} className="font-extrabold text-zinc-900">{t.bold}</b>;
    if (t.href) return isExternal(t.href) ? <a key={i} href={t.href} target="_blank" rel="noopener noreferrer" className={LINK}>{t.label}</a> : <a key={i} href={t.href} className={LINK}>{t.label}</a>;
    return <React.Fragment key={i}>{t.text}</React.Fragment>;
  });
}

function DataTable({ head, rows, note }) {
  const px = head.length > 5 ? 'px-1.5' : 'px-2'; // 휴대폰에서 옆으로 밀지 않고 다 보이게
  return (
    <figure className="space-y-2">
      <div className="overflow-x-auto rounded-lg border-2 border-arcade-ink bg-white" tabIndex={0} role="region" aria-label={`표: ${head[0]}별 비교`}>
        <table className="w-full text-left text-[13px] md:text-[14px]">
          <thead className="bg-arcade-ink text-white">
            <tr>{head.map((h, i) => <th key={h} scope="col" className={`${px} md:px-3 py-2 font-extrabold break-keep align-bottom leading-snug ${i ? 'text-right' : 'pl-3 min-w-[68px]'}`}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]} className="border-t border-dashed border-zinc-300 align-top">
                {r.map((c, i) => i === 0
                  ? <th key={i} scope="row" className="pl-3 pr-2 py-2 font-bold text-zinc-900 break-keep"><Inline text={c} /></th>
                  : <td key={i} className={`${px} md:px-3 py-2 text-right font-stat text-zinc-800 break-keep`}>{c ? <Inline text={c} /> : <span aria-label="해당 없음">-</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <figcaption className="text-[12.5px] text-zinc-600 leading-relaxed break-keep"><Inline text={note} /></figcaption>}
    </figure>
  );
}

/** 가로 막대: 숫자를 막대 옆에 그대로 적어 표 구실도 한다 */
function Bars({ title, unit, rows, note }) {
  const max = Math.max(...rows.map(([, v]) => v));
  return (
    <figure className="arcade-inset bg-white p-4 space-y-3">
      <figcaption className="text-[13.5px] font-extrabold text-zinc-900 break-keep">{title}</figcaption>
      {/* 이름 칸 너비를 모든 줄이 같이 써야 막대가 같은 자리에서 시작한다 */}
      <ul className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5 text-[13px]">
        {rows.map(([name, v]) => (
          <li key={name} className="contents">
            <span className="font-bold text-zinc-700 break-keep">{name}</span>
            <span className="flex items-center gap-2 min-w-0">
              <span aria-hidden="true" className="h-4 rounded-r bg-arcade-rose shrink-0" style={{ width: `calc((100% - 92px) * ${max ? v / max : 0})`, minWidth: v ? 3 : 0 }} />
              <span className="font-stat font-bold text-zinc-900 whitespace-nowrap">{v.toLocaleString('en-US')}{unit}</span>
            </span>
          </li>
        ))}
      </ul>
      {note && <p className="text-[12.5px] text-zinc-600 leading-relaxed break-keep">{note}</p>}
    </figure>
  );
}

function Block({ block: [type, v] }) {
  if (type === 'h2') return <h2 className="pt-3 text-[19px] md:text-[21px] font-black text-zinc-900 leading-snug break-keep">{v}</h2>;
  if (type === 'table') return <DataTable {...v} />;
  if (type === 'bars') return <Bars {...v} />;
  if (type === 'list') {
    return (
      <ul className="space-y-2">
        {v.map((t) => (
          <li key={t} className="flex gap-2.5">
            <span aria-hidden="true" className="mt-[10px] w-1.5 h-1.5 shrink-0 bg-arcade-rose" />
            <span><Inline text={t} /></span>
          </li>
        ))}
      </ul>
    );
  }
  if (type === 'box') {
    return (
      <aside className="arcade-inset bg-[#FEF3C7] p-4 text-[13.5px] leading-[1.75] text-zinc-800 space-y-1">
        <h2 className="text-[13.5px] font-black text-zinc-900">{v.title}</h2>
        <p><Inline text={v.text} /></p>
      </aside>
    );
  }
  return <p><Inline text={v} /></p>;
}

export function ReadIndex() {
  return (
    <div className={WRAP}>
      <header className="space-y-2">
        <h1 className="text-[26px] md:text-[32px] font-black text-zinc-900">읽을거리</h1>
        <p className="text-[14.5px] text-zinc-700 leading-relaxed break-keep">
          거장을 따라 사면 정말 벌었을지, 뉴스에 나온 매수가 무슨 뜻인지. 공시 원문의 숫자를 직접 세어 확인한 글을 모았습니다.
        </p>
      </header>
      <section className="arcade-card overflow-hidden" aria-label="글 목록">
        {ARTICLES.map((a) => (
          <ArticleRow key={a.slug} article={a} level="h2" />
        ))}
      </section>
      <p className="text-[13px] text-zinc-600 break-keep">
        글과 숫자를 어떻게 만들고 확인하는지는 <a href="/about" className={LINK}>서비스 소개</a>에 적어 두었습니다.
      </p>
    </div>
  );
}

export function ReadArticle({ slug }) {
  const a = findArticle(slug);
  const body = a && ARTICLE_BODIES[a.slug];
  if (!body) {
    return (
      <div className={WRAP}>
        <section className="arcade-card p-8 text-center space-y-3">
          <h1 className="text-[20px] font-black text-zinc-900 break-keep">글을 찾을 수 없어요</h1>
          <a href={READ_PATH} className="arcade-btn h-11 px-4 bg-arcade-gold text-zinc-900 text-[13.5px]">읽을거리 목록 보기</a>
        </section>
      </div>
    );
  }
  return (
    <div className={WRAP}>
      <a href={READ_PATH} className="inline-flex items-center gap-1 text-[13px] font-bold text-zinc-600 hover:text-zinc-900">
        <Icon name="chevron-left" size={14} /> 읽을거리
      </a>
      <article className="space-y-5">
        <header className="space-y-3 pb-4 border-b-2 border-arcade-ink">
          <span className="inline-block text-[12px] font-extrabold px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900">{a.tag}</span>
          <h1 className="text-[25px] md:text-[34px] font-black text-zinc-900 leading-tight break-keep [text-wrap:balance]">{a.title}</h1>
          <p className="text-[13px] text-zinc-600">
            <a href="/about" className="font-bold hover:underline">{ARTICLE_BYLINE}</a> · <time dateTime={a.date}>{articleDate(a.date)}</time>
            {a.updated && <> · <time dateTime={a.updated}>{articleDate(a.updated)}</time> 고침</>}
          </p>
        </header>
        <div className="space-y-4 text-[15.5px] md:text-[16px] leading-[1.85] text-zinc-800 break-keep">
          {body.map((b, i) => (
            <Block key={i} block={b} />
          ))}
        </div>
        <footer className="space-y-3 text-[12.5px] text-zinc-600 leading-relaxed break-keep">
          {a.fixes?.length > 0 && <p><b className="text-zinc-900">고친 내용</b> {a.fixes.join(' ')}</p>}
          <p>
            {ARTICLE_NOTE} 틀린 곳을 찾으셨다면 <a href={`mailto:${CONTACT_EMAIL}`} className="underline font-bold">{CONTACT_EMAIL}</a>으로 알려 주세요.
          </p>
        </footer>
      </article>
      <nav className="flex flex-wrap gap-2.5" aria-label="직접 확인해 보기">
        {a.more.map((m) => (
          <a key={m.href} href={m.href} className="arcade-btn h-11 px-4 bg-arcade-gold text-zinc-900 text-[13.5px]">
            {m.label} <Icon name="arrow-right" size={14} />
          </a>
        ))}
        <ShareChip title={a.title} path={articlePath(a.slug)} campaign="read_share" className="!h-11 !px-4 !text-[13.5px]" />
      </nav>
      <section className="arcade-card overflow-hidden" aria-labelledby="next-reads">
        <div className="arcade-subbar">
          <h2 id="next-reads" className="text-[15.5px] font-black text-zinc-900">이어서 읽기</h2>
        </div>
        {nextArticles(a.slug).map((n) => (
          <ArticleRow key={n.slug} article={n} />
        ))}
      </section>
    </div>
  );
}
