import { useEffect, useMemo, useState } from 'react'
import Navbar from './components/Navbar.jsx'
import PlanTab from './components/PlanTab.jsx'
import TrackTab from './components/TrackTab.jsx'
import InsightsTab from './components/InsightsTab.jsx'
import ToastStack from './components/Toast.jsx'
import useLocalStorage from './hooks/useLocalStorage.js'
import { getISODateLocal } from './utils/burnoutScore.js'

const LS_KEYS = {
  subjects: 'studyflow.subjects.v1',
  plan: 'studyflow.plan.v1',
  logs: 'studyflow.logs.v1',
  trackDrafts: 'studyflow.trackDrafts.v1',
}

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16)
}

export default function App() {
  const [activeTab, setActiveTab] = useState('Plan')

  const [subjects, setSubjects] = useLocalStorage(LS_KEYS.subjects, [])
  const [studyPlan, setStudyPlan] = useLocalStorage(LS_KEYS.plan, null)
  const [logs, setLogs] = useLocalStorage(LS_KEYS.logs, [])
  const [trackDrafts, setTrackDrafts] = useLocalStorage(LS_KEYS.trackDrafts, {})

  const [toasts, setToasts] = useState([])

  const todayISO = useMemo(() => getISODateLocal(new Date()), [])

  const todaysPlanDay = useMemo(() => {
    if (!studyPlan?.days?.length) return null
    return studyPlan.days.find((d) => d.date === todayISO) || null
  }, [studyPlan, todayISO])

  const todaysTasks = useMemo(() => {
    return todaysPlanDay?.tasks || []
  }, [todaysPlanDay])

  const todaysDraft = useMemo(() => {
    const fromStorage = trackDrafts?.[todayISO]
    if (fromStorage) return fromStorage

    return {
      date: todayISO,
      mood: null,
      tasks: todaysTasks.map((t, idx) => ({
        id: `${todayISO}-${idx}-${t.subject}`,
        subject: t.subject,
        duration: t.duration,
        topic: t.topic,
        status: 'pending', // pending | completed | skipped
        studiedMins: '',
      })),
    }
  }, [trackDrafts, todayISO, todaysTasks])

  useEffect(() => {
    if (!todaysTasks.length) return
    setTrackDrafts((prev) => {
      if (prev?.[todayISO]) return prev
      return { ...(prev || {}), [todayISO]: todaysDraft }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayISO, todaysTasks.length])

  function pushToast({ title, message, variant }) {
    const id = uid()
    setToasts((prev) => [...prev, { id, title, message, variant }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3000)
  }

  function dismissToast(id) {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }

  function removeSubject(id) {
    setSubjects((prev) => prev.filter((s) => s.id !== id))
  }

  function upsertLog(nextLog) {
    setLogs((prev) => {
      const without = prev.filter((l) => l.date !== nextLog.date)
      return [...without, nextLog].sort((a, b) => a.date.localeCompare(b.date))
    })
  }

  function saveTodaysLog() {
    const draft = trackDrafts?.[todayISO]
    if (!draft) {
      pushToast({
        title: 'Nothing to save',
        message: 'Generate a plan first, then track today’s progress.',
        variant: 'error',
      })
      return
    }

    const plannedMins = (draft.tasks || []).reduce((sum, t) => sum + (Number(t.duration) || 0), 0)
    const studiedMins = (draft.tasks || []).reduce((sum, t) => sum + (Number(t.studiedMins) || 0), 0)
    const completed = (draft.tasks || []).filter((t) => t.status === 'completed').length
    const skipped = (draft.tasks || []).filter((t) => t.status === 'skipped').length
    const total = (draft.tasks || []).length

    upsertLog({
      date: todayISO,
      plannedTasks: total,
      completedTasks: completed,
      skippedTasks: skipped,
      plannedMins,
      studiedMins,
      mood: draft.mood,
    })

    pushToast({ title: 'Saved', message: 'Today’s log saved to your device.', variant: 'success' })
  }

  const tabNode = useMemo(() => {
    if (activeTab === 'Plan') {
      return (
        <PlanTab
          subjects={subjects}
          setSubjects={setSubjects}
          removeSubject={removeSubject}
          studyPlan={studyPlan}
          setStudyPlan={setStudyPlan}
          pushToast={pushToast}
        />
      )
    }

    if (activeTab === 'Track') {
      return (
        <TrackTab
          todayISO={todayISO}
          todaysPlanDay={todaysPlanDay}
          subjectList={subjects}
          trackDraft={todaysDraft}
          setTrackDrafts={setTrackDrafts}
          onSave={saveTodaysLog}
          pushToast={pushToast}
        />
      )
    }

    return (
      <InsightsTab
        logs={logs}
        subjects={subjects}
        studyPlan={studyPlan}
        pushToast={pushToast}
      />
    )
  }, [
    activeTab,
    logs,
    pushToast,
    saveTodaysLog,
    setStudyPlan,
    setSubjects,
    setTrackDrafts,
    studyPlan,
    subjects,
    todayISO,
    todaysDraft,
    todaysPlanDay,
  ])

  return (
    <div className="app">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <div className="topSpacer" />
      <div className="container">
        <Navbar activeTab={activeTab} onChangeTab={setActiveTab} />
        <div className="page">
          <div className="panel">
            <div className="panelInner">
              <div className="tabWrap">
                <div key={activeTab} className="tabPanel">
                  {tabNode}
                </div>
              </div>
            </div>
          </div>
          <div className="spacer12" />
          <div className="subtitle">
            StudyFlow is frontend-only and stores everything locally on this device.
          </div>
        </div>
      </div>
    </div>
  )
}
