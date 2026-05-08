import React from 'react';
import { Wallet, Download, ArrowUpCircle, ArrowDownCircle, History, Headphones, Bell } from 'lucide-react';

const Index = () => {
  return (
    <div className="min-h-screen bg-gray-100 pb-20 font-sans">
      {/* Header & Balance Card */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-500 p-6 rounded-b-[40px] shadow-lg">
        <div className="flex justify-between items-center text-white mb-6">
          <h1 className="text-2xl font-black italic tracking-wider">WIN-BET</h1>
          <div className="flex gap-4">
            <Bell size={22} />
            <Download size={22} />
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-xl">
          <div className="flex items-center gap-2 text-gray-400 mb-1">
            <Wallet size={16} />
            <span className="text-xs font-bold uppercase tracking-tight">Available Balance</span>
          </div>
          <div className="text-3xl font-black text-gray-900">৳ 0.00</div>
          
          <div className="grid grid-cols-2 gap-4 mt-6">
            <button className="bg-blue-600 text-white py-3 rounded-2xl font-bold shadow-lg shadow-blue-200 active:scale-95 transition-all">
              Deposit
            </button>
            <button className="bg-gray-100 text-blue-600 py-3 rounded-2xl font-bold active:scale-95 transition-all">
              Withdraw
            </button>
          </div>
        </div>
      </div>

      {/* Notice Board */}
      <div className="px-4 mt-4">
        <div className="bg-white p-3 rounded-2xl shadow-sm flex items-center gap-3 border border-blue-50">
          <div className="bg-blue-100 text-blue-600 p-2 rounded-xl">
            <Bell size={18} />
          </div>
          <marquee className="text-sm font-medium text-gray-600">
            Welcome to Win-Bet! Follow the official signal for 100% profit. Happy trading!
          </marquee>
        </div>
      </div>

      {/* Game Selection */}
      <div className="p-4 grid grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-green-400 to-emerald-600 p-5 rounded-[30px] text-white shadow-lg relative overflow-hidden">
          <div className="relative z-10">
            <h3 className="text-xl font-black">Wingo</h3>
            <p className="text-[10px] opacity-80 font-bold uppercase">Predict Color</p>
            <button className="mt-4 bg-white/20 backdrop-blur-md px-4 py-1.5 rounded-full text-xs font-bold">Play Now</button>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-20 transform rotate-12">
            <Wallet size={80} />
          </div>
        </div>
        
        <div className="bg-gradient-to-br from-rose-500 to-orange-500 p-5 rounded-[30px] text-white shadow-lg relative overflow-hidden">
          <div className="relative z-10">
            <h3 className="text-xl font-black">K3 Lotre</h3>
            <p className="text-[10px] opacity-80 font-bold uppercase">Fast Draw</p>
            <button className="mt-4 bg-white/20 backdrop-blur-md px-4 py-1.5 rounded-full text-xs font-bold">Enter</button>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-20 transform rotate-12">
             <History size={80} />
          </div>
        </div>
      </div>

      {/* Quick Menu */}
      <div className="px-4 grid grid-cols-4 gap-2">
        {[
          { icon: <History size={20}/>, label: 'History' },
          { icon: <Download size={20}/>, label: 'App' },
          { icon: <Headphones size={20}/>, label: 'Support' },
          { icon: <ArrowUpCircle size={20}/>, label: 'Activity' }
        ].map((item, i) => (
          <div key={i} className="flex flex-col items-center p-3 bg-white rounded-2xl shadow-sm border border-gray-50">
            <div className="text-blue-500 mb-1">{item.icon}</div>
            <span className="text-[10px] font-bold text-gray-500">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Index;
        
