import { useLocation, useNavigate } from 'react-router-dom';
import { Home, Wallet, Users, User, Gamepad2 } from 'lucide-react';

const tabs = [
  { path: '/', icon: Home, label: 'Home' },
  { path: '/game', icon: Gamepad2, label: 'Win Go' },
  { path: '/wallet', icon: Wallet, label: 'Wallet' },
  { path: '/promotion', icon: Users, label: 'Promo' },
  { path: '/account', icon: User, label: 'Account' },
];

const BottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-[9999] bg-surface-1 border-t border-border safe-bottom">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto pb-[env(safe-area-inset-bottom)]">
        {tabs.map(tab => {
          const active = location.pathname === tab.path;
          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              className={`flex flex-col items-center gap-1 px-3 py-1 transition-colors ${active ? 'text-gold' : 'text-muted-foreground'}`}
            >
              <tab.icon className="h-5 w-5" />
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNav;
