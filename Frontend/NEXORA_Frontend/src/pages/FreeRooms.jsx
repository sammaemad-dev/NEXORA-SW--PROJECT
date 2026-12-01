import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { Badge, Card, Empty, ErrorBox, PageHeader, Spinner } from '../components/ui.jsx';
import RoomCard from '../components/RoomCard.jsx';

// Student view: rooms that are online, empty and not in a lecture, ranked by comfort.
export default function FreeRooms() {
  const { api } = useData();
  const { t } = useT();
  const q = useQuery(() => api.rooms(), [], { interval: 3000 });
  const free = (q.data ?? [])
    .filter((r) => r.online && !r.state.occupied && !r.lecture)
    .map((r) => ({ r, comfy: r.state.temp <= 27 && (r.state.lux >= 250 || r.state.light_on), score: Math.abs((r.state.temp ?? 40) - 24) }))
    .sort((a, b) => Number(b.comfy) - Number(a.comfy) || a.score - b.score);
  return (
    <>
      <PageHeader title={t('Free rooms for studying')} subtitle={t('Empty rooms with no lecture right now, most comfortable first.')} />
      <ErrorBox error={q.error} />
      {q.loading ? <Spinner /> : free.length === 0 ? (
        <Card><Empty title={t('No free rooms right now')} text={t('Check again in a few minutes.')} /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {free.map(({ r, comfy }) => (
            <div key={r.id} className="relative">
              {comfy && <Badge tone="green" className="absolute -top-2 end-3 z-10">{t('Comfortable')}</Badge>}
              <RoomCard room={r} compact />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
