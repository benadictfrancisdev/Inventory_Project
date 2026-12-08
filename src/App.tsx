import { AppShell } from './components/layout/AppShell';
import { InventoryProvider, useInventory } from './context/InventoryContext';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { MovementReportsPage } from './pages/MovementReportsPage';
import { StockInwardPage } from './pages/StockInwardPage';
import { StockOperationsPage } from './pages/StockOperationsPage';

function ActiveScreen() {
  const { activePage } = useInventory();

  switch (activePage) {
    case 'dashboard':
      return <DashboardPage />;
    case 'inventory':
      return <InventoryPage />;
    case 'stock-inward':
      return <StockInwardPage />;
    case 'stock-operations':
      return <StockOperationsPage />;
    case 'movement-reports':
      return <MovementReportsPage />;
  }
}

export default function App() {
  return (
    <InventoryProvider>
      <AppShell>
        <ActiveScreen />
      </AppShell>
    </InventoryProvider>
  );
}
