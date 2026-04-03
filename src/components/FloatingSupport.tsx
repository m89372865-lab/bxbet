import { MessageCircle } from 'lucide-react';

const FloatingSupport = () => {
  const supportLink = localStorage.getItem('bxbet_support_link') || 'https://t.me/BXBETSupport';

  return (
    <a
      href={supportLink}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-24 right-4 z-50 w-14 h-14 rounded-full gradient-gold flex items-center justify-center glow-gold animate-pulse-gold shadow-lg"
      aria-label="Contact Support"
    >
      <MessageCircle className="h-6 w-6 text-primary-foreground" />
    </a>
  );
};

export default FloatingSupport;
