// import React from 'react';
// import { NavLink } from 'react-router-dom';

// const navItems = [
//   {
//     to: '/dashboard',
//     label: 'Dashboard',
//     icon: (
//       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//         <rect x="3" y="3" width="7" height="9" rx="1" />
//         <rect x="14" y="3" width="7" height="5" rx="1" />
//         <rect x="14" y="12" width="7" height="9" rx="1" />
//         <rect x="3" y="16" width="7" height="5" rx="1" />
//       </svg>
//     ),
//   },
//   {
//     to: '/clients',
//     label: 'Clients',
//     icon: (
//       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//         <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
//         <circle cx="9" cy="7" r="4" />
//         <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
//         <path d="M16 3.13a4 4 0 0 1 0 7.75" />
//       </svg>
//     ),
//   },
//   {
//     to: '/doctors',
//     label: 'Doctors',
//     icon: (
//       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//         <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
//         <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
//         <circle cx="20" cy="10" r="2" />
//       </svg>
//     ),
//   },
//   {
//     to: '/bookings',
//     label: 'Bookings',
//     icon: (
//       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//         <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
//         <line x1="16" y1="2" x2="16" y2="6" />
//         <line x1="8" y1="2" x2="8" y2="6" />
//         <line x1="3" y1="10" x2="21" y2="10" />
//       </svg>
//     ),
//   },
//   {
//     to: '/plans',
//     label: 'Plans',
//     icon: (
//       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//         <rect x="2" y="5" width="20" height="14" rx="2" />
//         <line x1="2" y1="10" x2="22" y2="10" />
//       </svg>
//     ),
//   },
//   {
//     to: '/subscription',
//     label: 'Subscription',
//     icon: (
//       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//         <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
//         <path d="M21 3v5h-5" />
//       </svg>
//     ),
//   },
//   {
//     to: '/coupons',
//     label: 'Coupons',
//     icon: (
//       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//         <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
//         <line x1="7" y1="7" x2="7.01" y2="7" />
//       </svg>
//     ),
//   },
// ];

// function Sidebar({ isOpen, onToggle, onClose }) {
//   return (
//     <>
//       {isOpen && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
//       <aside
//         className={`sidebar ${isOpen ? 'open' : 'collapsed'}`}
//         aria-label="Main navigation"
//       >
//         <div className="sidebar-header">
//           <div className="brand-mark">TH</div>
//           {isOpen && (
//             <div className="brand-text">
//               <span className="brand-title">Timely Health</span>
//               <span className="brand-subtitle">Super Admin</span>
//             </div>
//           )}
//           <button
//             type="button"
//             className="sidebar-toggle-btn"
//             onClick={onToggle}
//             aria-label={isOpen ? 'Close sidebar' : 'Open sidebar'}
//             title={isOpen ? 'Close sidebar' : 'Open sidebar'}
//           >
//             {isOpen ? '‹' : '›'}
//           </button>
//         </div>

//         <nav className="sidebar-nav">
//           {isOpen && <div className="sidebar-section-label">Menu</div>}
//           {navItems.map((item) => (
//             <NavLink
//               key={item.to}
//               to={item.to}
//               title={item.label}
//               className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
//               onClick={() => {
//                 if (window.innerWidth <= 900) {
//                   onClose();
//                 }
//               }}
//             >
//               <span className="sidebar-icon">{item.icon}</span>
//               {isOpen && <span className="sidebar-label">{item.label}</span>}
//             </NavLink>
//           ))}
//         </nav>

//         <div className="sidebar-footer">
//           <div className="sidebar-footer-card" title="API: localhost:6098">
//             <span className="status-dot" />
//             {isOpen && (
//               <div>
//                 <div className="footer-title">Admin Console</div>
//                 <div className="footer-subtitle">API: localhost:6098</div>
//               </div>
//             )}
//           </div>
//         </div>
//       </aside>
//     </>
//   );
// }

// export default Sidebar;







import React from 'react';
import { NavLink } from 'react-router-dom';

const navItems = [
  // ... your existing navItems (unchanged)
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="9" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="16" width="7" height="5" rx="1" />
      </svg>
    ),
  },
  {
    to: '/clients',
    label: 'Clients',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    to: '/doctors',
    label: 'Doctors',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
        <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
        <circle cx="20" cy="10" r="2" />
      </svg>
    ),
  },
  {
    to: '/bookings',
    label: 'Bookings',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    to: '/plans',
    label: 'Plans',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
      </svg>
    ),
  },
  {
    to: '/subscription',
    label: 'Subscription',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
    ),
  },
  {
    to: '/coupons',
    label: 'Coupons',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
        <line x1="7" y1="7" x2="7.01" y2="7" />
      </svg>
    ),
  },
   {
  to: '/profile-highlighter',
  label: 'Profile Highlighter',
  icon: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M17 7v3a2.5 2.5 0 0 0 2.5 2.5" />
      <circle cx="19.5" cy="12.5" r="1" />
    </svg>
  ),
},
];

function Sidebar({ isOpen, onOpen, onToggle, onClose }) {
  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside
        className={`sidebar ${isOpen ? 'open' : 'collapsed'}`}
        aria-label="Main navigation"
        onMouseEnter={() => {
          if (window.innerWidth > 900 && onOpen) {
            onOpen();
          }
        }}
        onMouseLeave={() => {
          if (window.innerWidth > 900 && onClose) {
            onClose();
          }
        }}
      >
        <div className="sidebar-header">
          <div className="brand-mark">TH</div>
          <div className="brand-text">
            <span className="brand-title">Timely Health</span>
            <span className="brand-subtitle">Super Admin</span>
          </div>
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={onToggle}
            aria-label={isOpen ? 'Close sidebar' : 'Open sidebar'}
            title={isOpen ? 'Close sidebar' : 'Open sidebar'}
          >
            {isOpen ? '‹' : '›'}
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Menu</div>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              title={item.label}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              onClick={() => {
                if (window.innerWidth <= 900) {
                  onClose();
                }
              }}
            >
              <span className="sidebar-icon">{item.icon}</span>
              <span className="sidebar-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-card" title="API: localhost:6098">
            <span className="status-dot" />
            <div className="sidebar-footer-text">
              <div className="footer-title">Admin Console</div>
              <div className="footer-subtitle">API: localhost:6098</div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;