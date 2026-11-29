export default function PageHeader({
  eyebrow,
  title,
  sub,
  aside,
}: {
  eyebrow: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="page-head">
      <div className="page-head-main">
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {sub ? <p className="page-head-sub">{sub}</p> : null}
      </div>
      {aside ? <div className="page-head-aside">{aside}</div> : null}
    </div>
  );
}
