import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Phone, Lock, Eye, EyeOff, Gift } from 'lucide-react';
import { toast } from 'sonner';

const RegisterPage = () => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) { toast.error('Passwords do not match'); return; }
    if (!inviteCode) { toast.error('Invite code is required'); return; }
    if (register(phone, password, inviteCode)) {
      toast.success('Account created successfully!');
      navigate('/');
    } else {
      toast.error('Phone number already registered');
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 bg-background">
      <div className="w-full max-w-sm animate-slide-up">
        <h1 className="font-display text-3xl font-bold text-center gradient-gold-text mb-2">BX BET</h1>
        <p className="text-muted-foreground text-center text-sm mb-8">Create your account</p>

        <form onSubmit={handleRegister} className="space-y-4">
          <div className="relative">
            <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Phone Number" value={phone} onChange={e => setPhone(e.target.value)} className="pl-10 bg-surface-2 border-border" required />
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input type={showPassword ? 'text' : 'password'} placeholder="Login Password" value={password} onChange={e => setPassword(e.target.value)} className="pl-10 pr-10 bg-surface-2 border-border" required />
            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 text-muted-foreground">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input type="password" placeholder="Confirm Password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="pl-10 bg-surface-2 border-border" required />
          </div>
          <div className="relative">
            <Gift className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Invite Code (Required)" value={inviteCode} onChange={e => setInviteCode(e.target.value)} className="pl-10 bg-surface-2 border-border" required />
          </div>
          <Button type="submit" variant="gold" className="w-full h-12 text-base">
            Register
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground mt-6">
          Already have an account?{' '}
          <button onClick={() => navigate('/login')} className="text-gold hover:underline font-medium">
            Sign In
          </button>
        </p>
      </div>
    </div>
  );
};

export default RegisterPage;
