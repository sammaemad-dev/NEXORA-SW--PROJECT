import { Navigate, Route, Routes } from 'react-router-dom';
import Layout, { RoleGate } from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Overview from './pages/Overview.jsx';
import FreeRooms from './pages/FreeRooms.jsx';
import RoomDetail from './pages/RoomDetail.jsx';
import Energy from './pages/Energy.jsx';
import Control from './pages/Control.jsx';
import Alerts from './pages/Alerts.jsx';
import Analytics from './pages/Analytics.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Roi from './pages/Roi.jsx';
import Report from './pages/Report.jsx';
import Settings from './pages/Settings.jsx';

const A = ['admin'];
const AT = ['admin', 'technician'];

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/app" element={<Layout />}>
        <Route index element={<RoleGate allow={AT}><Overview /></RoleGate>} />
        <Route path="free" element={<RoleGate allow={['student']}><FreeRooms /></RoleGate>} />
        <Route path="rooms/:id" element={<RoleGate allow={AT}><RoomDetail /></RoleGate>} />
        <Route path="energy" element={<RoleGate allow={A}><Energy /></RoleGate>} />
        <Route path="control" element={<RoleGate allow={AT}><Control /></RoleGate>} />
        <Route path="alerts" element={<RoleGate allow={AT}><Alerts /></RoleGate>} />
        <Route path="analytics" element={<RoleGate allow={A}><Analytics /></RoleGate>} />
        <Route path="leaderboard" element={<Leaderboard />} />
        <Route path="roi" element={<RoleGate allow={A}><Roi /></RoleGate>} />
        <Route path="report" element={<RoleGate allow={A}><Report /></RoleGate>} />
        <Route path="settings" element={<RoleGate allow={A}><Settings /></RoleGate>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
