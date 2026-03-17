export default function Navbar({ activeTab, onChangeTab }) {
  const tabs = ['Plan', 'Track', 'Insights']
  return (
    <div className="panel">
      <div className="panelInner">
        <div className="row">
          <div>
            <h1 className="h1">StudyFlow</h1>
            <p className="subtitle">Dark academia planning, modern productivity, burnout-aware.</p>
          </div>
          <div className="right" />
          <div className="row" role="tablist" aria-label="StudyFlow tabs">
            {tabs.map((t) => {
              const isActive = t === activeTab
              return (
                <button
                  key={t}
                  className={`btn ${isActive ? 'btnPrimary' : ''}`}
                  onClick={() => onChangeTab(t)}
                  role="tab"
                  aria-selected={isActive}
                >
                  {t}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

