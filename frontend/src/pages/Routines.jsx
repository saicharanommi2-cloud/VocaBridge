import React, { useState } from 'react';
import { Clock, CheckCircle2, Circle, Plus, Trash2, Volume2, RotateCcw } from 'lucide-react';

const DEFAULT_STARTER_ROUTINES = [
  { id: 'rt_wake', title: 'Wake up & Freshen up', timeSlot: '07:00', icon: 'sun', completed: false, order: 1 },
  { id: 'rt_med', title: 'Morning Medicine', timeSlot: '08:00', icon: 'medicine', completed: false, order: 2 },
  { id: 'rt_breakfast', title: 'Breakfast & Water', timeSlot: '08:30', icon: 'food', completed: false, order: 3 },
  { id: 'rt_rest', title: 'Afternoon Rest', timeSlot: '13:30', icon: 'sleep', completed: false, order: 4 },
  { id: 'rt_dinner', title: 'Dinner & Evening Medicine', timeSlot: '20:00', icon: 'food', completed: false, order: 5 },
];

export function Routines({ routines, onSaveRoutine, onDeleteRoutine, onSpeakText }) {
  const [title, setTitle] = useState('');
  const [timeSlot, setTimeSlot] = useState('09:00');

  const sorted = [...routines].sort((a, b) => String(a.timeSlot).localeCompare(String(b.timeSlot)));
  const nowItem = sorted.find((r) => !r.completed);
  const nextItem = sorted.filter((r) => !r.completed)[1];

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onSaveRoutine({
      id: `rt_${Date.now()}`,
      title: title.trim(),
      timeSlot,
      icon: 'clock',
      completed: false,
      order: routines.length + 1,
    });
    setTitle('');
  };

  const handleLoadStarter = async () => {
    for (const r of DEFAULT_STARTER_ROUTINES) {
      await onSaveRoutine({ ...r, id: `${r.id}_${Date.now()}` });
    }
  };

  const handleResetDay = async () => {
    for (const r of routines) {
      if (r.completed) await onSaveRoutine({ ...r, completed: false });
    }
  };

  return (
    <div className="page-stack">
      <div className="hero-compact">
        <div>
          <h1 className="page-title">Daily Routine</h1>
          <p className="page-subtitle">Visual Now &amp; Next schedule — tap any step to speak it aloud.</p>
        </div>
        {routines.length > 0 && (
          <button type="button" className="btn-outline" onClick={handleResetDay}>
            <RotateCcw size={16} /> Reset Today
          </button>
        )}
      </div>

      {/* Now & Next Focus Banner */}
      {(nowItem || nextItem) && (
        <div className="now-next-grid">
          {nowItem && (
            <button
              type="button"
              className="now-next-card is-now"
              onClick={() => onSpeakText(`Right now: ${nowItem.title}`)}
            >
              <span className="nn-tag">NOW • {nowItem.timeSlot}</span>
              <strong>{nowItem.title}</strong>
              <Volume2 size={18} />
            </button>
          )}
          {nextItem && (
            <button
              type="button"
              className="now-next-card is-next"
              onClick={() => onSpeakText(`Next at ${nextItem.timeSlot}: ${nextItem.title}`)}
            >
              <span className="nn-tag">NEXT • {nextItem.timeSlot}</span>
              <strong>{nextItem.title}</strong>
              <Volume2 size={18} />
            </button>
          )}
        </div>
      )}

      {/* Checklist */}
      <section className="panel-card">
        <div className="panel-header">
          <div className="section-title-row">
            <Clock size={20} />
            <h2 className="section-title">Today&apos;s Schedule ({routines.filter((r) => r.completed).length}/{routines.length})</h2>
          </div>
        </div>

        {sorted.length ? (
          <div className="routine-list">
            {sorted.map((item) => (
              <div key={item.id} className={`routine-row ${item.completed ? 'done' : ''}`}>
                <button
                  type="button"
                  className="routine-check"
                  onClick={() => onSaveRoutine({ ...item, completed: !item.completed })}
                  aria-label={item.completed ? `Mark ${item.title} incomplete` : `Mark ${item.title} done`}
                >
                  {item.completed ? <CheckCircle2 size={24} /> : <Circle size={24} />}
                </button>
                <div className="routine-info">
                  <span className="routine-time">{item.timeSlot}</span>
                  <strong className="routine-title">{item.title}</strong>
                </div>
                <button
                  type="button"
                  className="vb-icon-btn"
                  onClick={() => onSpeakText(item.title)}
                  aria-label={`Speak ${item.title}`}
                >
                  <Volume2 size={18} />
                </button>
                <button
                  type="button"
                  className="vb-icon-btn danger"
                  onClick={() => onDeleteRoutine(item.id)}
                  aria-label={`Delete ${item.title}`}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-inline-card">
            <p style={{ marginBottom: 12 }}>No daily routine steps yet.</p>
            <button type="button" className="sb-btn sb-btn-primary" onClick={handleLoadStarter}>
              Load Starter Daily Schedule
            </button>
          </div>
        )}

        <form className="routine-add-form" onSubmit={handleAdd}>
          <input
            type="time"
            className="text-input routine-time-input"
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
          />
          <input
            type="text"
            className="text-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add routine step (e.g. Evening walk)"
            required
          />
          <button type="submit" className="sb-btn sb-btn-primary">
            <Plus size={18} /> Add
          </button>
        </form>
      </section>
    </div>
  );
}
