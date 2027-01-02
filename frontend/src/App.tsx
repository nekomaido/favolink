import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom';
import { observer } from 'mobx-react-lite';
import { useContext, useEffect } from 'react';
import { StoreContext } from './store/storeContext';
import { Login } from './pages/Login.tsx';
import { Setup } from './pages/Setup.tsx';
import { SetupImport } from './pages/SetupImport.tsx';
import { SetupIntegrations } from './pages/SetupIntegrations.tsx';
import { Toaster } from './components/ui/sonner';
import { NotFound } from './layouts/NotFound.tsx';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner.tsx';
import { ItemList } from '@/pages/ItemList.tsx';
import { Overview } from '@/pages/Overview.tsx';
import { CreateItem } from '@/pages/CreateItem.tsx';
import { EditItem } from '@/pages/EditItem.tsx';

const InitMiddleware = observer(() => {
  const store = useContext(StoreContext);

  useEffect(() => {
    void store.checkSession();
    void store.prefStore.loadBranding();
  }, [store]);

  if (store.authState === 'loading') {
    return (
      <div className="bg-background flex h-full min-h-screen w-full flex-col items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
});

const AuthMiddleware = observer(() => {
  const store = useContext(StoreContext);
  const location = useLocation();

  if (store.authState === 'locked') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
});

const SetupMiddleware = observer(() => {
  const store = useContext(StoreContext);

  if (store.authState === 'setup') {
    return <Navigate to="/setup" replace />;
  }

  return <Outlet />;
});

function RouteErrorBoundary() {
  return (
    <NotFound>
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-muted-foreground mt-2 text-sm">Reload the page to try again.</p>
      <Button className="mt-4" onClick={() => window.location.reload()}>
        Reload page
      </Button>
    </NotFound>
  );
}

const router = createBrowserRouter([
  {
    element: <InitMiddleware />,
    ErrorBoundary: RouteErrorBoundary,
    children: [
      {
        element: <SetupMiddleware />,
        children: [
          { path: '/login', element: <Login /> },
          {
            element: <AuthMiddleware />,
            children: [
              { path: '/', element: <ItemList /> },
              { path: '/overview', element: <Overview /> },
              { path: '/setup/import', element: <SetupImport /> },
              { path: '/setup/integrations', element: <SetupIntegrations /> },
              { path: '/create-item', element: <CreateItem /> },
              { path: '/edit-item/:itemID', element: <EditItem /> },
            ],
          },
        ],
      },
      { path: '/setup', element: <Setup />, id: 'setup' },
    ],
  },
  { path: '*', element: <NotFound />, ErrorBoundary: RouteErrorBoundary },
]);

export const App = () => {
  return <RouterProvider router={router} />;
};
