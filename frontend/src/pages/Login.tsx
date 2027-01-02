import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import z from 'zod';
import { useContext, useEffect } from 'react';
import { StoreContext } from '@/store/storeContext';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '../components/ui/form';
import { useLocation, useNavigate } from 'react-router-dom';
import { observer } from 'mobx-react-lite';
import { Auth } from '@/layouts/Auth.tsx';
import { Spinner } from '@/components/ui/spinner.tsx';
import { ApiError } from '../../../src/api';

const formSchema = z.object({
  password: z.string().min(1, { message: 'Password is required' }).max(256),
});
export const Login = observer(() => {
  const location = useLocation();
  const store = useContext(StoreContext);
  const navigate = useNavigate();

  // Redirect if user already logged in
  useEffect(() => {
    if (store.authState !== 'authenticated') {
      return;
    }

    const redirectUrl = location.state?.from?.pathname
      ? location.state.from.pathname + (location.state.from.search || '') + (location.state.from.hash || '')
      : '/';
    navigate(redirectUrl, { replace: true });
  }, [
    store.authState,
    location.state?.from?.pathname,
    location.state?.from?.search,
    location.state?.from?.hash,
    navigate,
  ]);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      password: '',
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    form.clearErrors();
    try {
      await store.login(values);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        form.setError('password', { message: error.message }, { shouldFocus: true });
      } else {
        form.setError('root', {
          message: error instanceof ApiError ? error.message : 'Could not sign in. Try again.',
        });
      }
    }
  }

  return (
    <Auth>
      <div className="w-full max-w-sm min-w-xs">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Sign in to Favolink</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-6 pb-3 text-left">
                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem className="gap-3">
                        <div className="flex items-center">
                          <FormLabel>Password</FormLabel>
                        </div>
                        <FormControl>
                          <Input type="password" autoComplete="current-password" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {form.formState.errors.root && (
                    <p role="alert" className="text-destructive text-sm">
                      {form.formState.errors.root.message}
                    </p>
                  )}
                  <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting && <Spinner />}
                    Sign in
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </Form>
      </div>
    </Auth>
  );
});
