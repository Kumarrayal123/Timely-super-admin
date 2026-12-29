import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Dashboard from './Pages/Dashboard';
import Clients from './Pages/Clients';
import ClientDetails from './Pages/ClientDetails';
import Doctors from './Pages/Doctors';
import Bookings from './Pages/Bookings';
import Plans from './Pages/Plans';
import Subscription from './Pages/Subscription';
import Coupons from './Pages/Coupons';
import './App.css';

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <BrowserRouter>
      <div className="app-shell">
        <Sidebar
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen((prev) => !prev)}
          onClose={() => setSidebarOpen(false)}
        />

        <div className="main-wrapper">
          <header className="mobile-topbar">
            <button
              type="button"
              className="menu-toggle-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle menu"
            >
              ☰
            </button>
            <span className="mobile-topbar-title">Timely Health Admin</span>
          </header>

          <main className="main-content">
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/clients" element={<Clients />} />
              <Route path="/clients/:id" element={<ClientDetails />} />
              <Route path="/doctors" element={<Doctors />} />
              <Route path="/bookings" element={<Bookings />} />
              <Route path="/plans" element={<Plans />} />
              <Route path="/subscription" element={<Subscription />} />
              <Route path="/coupons" element={<Coupons />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}

export default App;
