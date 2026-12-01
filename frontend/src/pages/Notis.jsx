import Notifications, { useNotes } from "../components/Notifications.jsx";
import PushToggle from "../components/PushToggle.jsx";

export default function Notis() {
  const [notes, setNotes] = useNotes();
  return (
    <>
      <h2>Notifikasi</h2>
      <PushToggle />
      <p className="muted small">Tekan notifikasi untuk terus ke kerja berkaitan. Maklumat dan tugasan boleh dipadam (✕). Amaran awal 🔒 dibuka pada latihan seterusnya; amaran ulangan boleh dipadam terus.</p>
      {!notes && <div className="skel" />}
      <Notifications notes={notes} setNotes={setNotes} />
    </>
  );
}
