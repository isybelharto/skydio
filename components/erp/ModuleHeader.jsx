export default function ModuleHeader({ title, description, metrics = [] }) {
  return <>
    <header className="module-heading"><h1>{title}</h1><p>{description}</p></header>
    {metrics.length > 0 && <dl className="module-metrics">
      {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
  </>;
}
