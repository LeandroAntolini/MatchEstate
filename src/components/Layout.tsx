import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { QuickLeadLauncher } from './QuickLeadLauncher';
import { useAppStore } from '../store';
import { cn } from '../lib/utils';

export function Layout() {
  const { isSidebarOpen, setSidebarOpen } = useAppStore();

  React.useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    };

    // Initial check on mount only
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [setSidebarOpen]); // Removed isSidebarOpen to prevent loop/instant close on mobile click

  return (
    <div className="min-h-screen bg-background flex">
      <Sidebar />
      <main 
        className={cn(
          "flex-1 transition-all duration-300 flex flex-col min-w-0",
          isSidebarOpen ? "lg:ml-[240px]" : "lg:ml-[64px]"
        )}
      >
        <Header />
        <QuickLeadLauncher />
        <div className="p-4 pb-24 sm:p-6 flex-1 overflow-x-hidden">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
