import React from 'react';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * PrintSchedule — renders a hidden print-optimized view of today's appointments.
 * Triggered via window.print() from the parent.
 */
const PrintSchedule = ({ appointments, physicianName, clinicName }) => {
    const today = new Date();
    const todayStr = today.toDateString();
    const todayAppts = appointments
        .filter(a => new Date(a.appointmentDate).toDateString() === todayStr)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const STATUS_LABEL = {
        PENDING: 'Pending',
        CONFIRMED: 'Confirmed',
        COMPLETED: 'Completed',
        CANCELLED: 'Cancelled',
        NO_SHOW: 'No Show',
    };

    const TYPE_LABEL = {
        IN_PERSON: 'In-Person',
        VIDEO: 'Video',
        PHONE: 'Phone',
        WALK_IN: 'Walk-In',
    };

    return (
        <div className="print-only" style={{ display: 'none' }}>
            <style>{`
                @media print {
                    body * { visibility: hidden; }
                    .print-only, .print-only * { visibility: visible !important; }
                    .print-only {
                        display: block !important;
                        position: fixed;
                        top: 0; left: 0;
                        width: 100%;
                        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
                        color: #111;
                        background: #fff;
                        padding: 32px 40px;
                        box-sizing: border-box;
                    }
                }
            `}</style>

            {/* Header */}
            <div style={{ borderBottom: '2px solid #000', paddingBottom: 12, marginBottom: 20 }}>
                <div style={{ fontSize: 22, fontWeight: 700 }}>Daily Schedule</div>
                <div style={{ fontSize: 14, marginTop: 4, color: '#333' }}>
                    {today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </div>
                {physicianName && <div style={{ fontSize: 13, color: '#555', marginTop: 2 }}>Dr. {physicianName}</div>}
                {clinicName && <div style={{ fontSize: 13, color: '#555' }}>{clinicName}</div>}
            </div>

            {todayAppts.length === 0 ? (
                <p style={{ color: '#666', fontStyle: 'italic' }}>No appointments scheduled for today.</p>
            ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                        <tr style={{ backgroundColor: '#f5f5f5' }}>
                            {['#', 'Time', 'Patient', 'Reason', 'Type', 'Status', 'Clinic'].map(h => (
                                <th key={h} style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #ccc', fontWeight: 600 }}>{h}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {todayAppts.map((a, i) => (
                            <tr key={a.id} style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '8px 10px', color: '#666' }}>{i + 1}</td>
                                <td style={{ padding: '8px 10px', fontWeight: 600 }}>{a.startTime} – {a.endTime}</td>
                                <td style={{ padding: '8px 10px' }}>{a.patientUser?.displayName || a.clinicPatient?.name || '—'}</td>
                                <td style={{ padding: '8px 10px', color: '#555' }}>{a.reason || '—'}</td>
                                <td style={{ padding: '8px 10px' }}>{TYPE_LABEL[a.appointmentType] || 'In-Person'}</td>
                                <td style={{ padding: '8px 10px' }}>{STATUS_LABEL[a.status] || a.status}</td>
                                <td style={{ padding: '8px 10px', color: '#555' }}>{a.clinic?.name || '—'}</td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td colSpan={7} style={{ paddingTop: 14, fontSize: 12, color: '#888' }}>
                                Total: {todayAppts.length} appointment{todayAppts.length !== 1 ? 's' : ''} — Printed {new Date().toLocaleTimeString()}
                            </td>
                        </tr>
                    </tfoot>
                </table>
            )}
        </div>
    );
};

export default PrintSchedule;
