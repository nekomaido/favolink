import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card.tsx';
import { observer } from 'mobx-react-lite';
import { useContext, useState } from 'react';
import { StoreContext } from '@/store/storeContext.ts';
import { Navigate, useNavigate } from 'react-router-dom';

export const Setup = observer(() => {
  const store = useContext(StoreContext);
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);

  const submit = async () => {
    setIsLoading(true);
    const success = await store.initializeDatabase();
    if (success) {
      navigate('/setup/auth', { replace: true });
    }
    setIsLoading(false);
  };

  if (!isLoading && !store.isSetupRequired) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-start gap-8 px-3 py-16 text-left">
      <Logo large />
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="text-lg">Welcome to Favolink!</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-8">
          <p>Set up your private bookmark library to start using Favolink.</p>

          <div className="rounded-lg bg-blue-100 p-4 dark:bg-blue-600">
            <p className="italic">
              <strong>Note:</strong> Your database is ready. Next, create your owner account.
            </p>
          </div>
          <Button className="w-full" disabled={isLoading} onClick={submit}>
            {isLoading ? 'Opening...' : 'Get started'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
});
