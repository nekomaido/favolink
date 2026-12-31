import { useContext } from 'react';
import { LogOut } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import z from 'zod';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { StoreContext } from '@/store/storeContext';

const password = z.string().max(256).min(12, { message: 'Password must be at least 12 characters.' });
const formSchema = z
  .object({
    current: z.string().min(1),
    password,
    confirm_password: password,
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords don't match",
    path: ['confirm_password'],
  });

export function UserPasswordEdit() {
  const store = useContext(StoreContext);
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { current: '', password: '', confirm_password: '' },
  });

  const submit = async (values: z.infer<typeof formSchema>) => {
    if (await store.updatePassword(values)) form.reset();
  };

  return (
    <Form {...form}>
      <form aria-label="Change password" onSubmit={form.handleSubmit(submit)} className="grid gap-4">
        <FormField
          control={form.control}
          name="current"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Current password</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="current-password" required {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid items-start gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>New password</FormLabel>
                <FormControl>
                  <Input
                    type="password"
                    placeholder="At least 12 characters"
                    autoComplete="new-password"
                    required
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="confirm_password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Confirm new password</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" required {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" onClick={store.logOut}>
            <LogOut />
            Log out
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Spinner />}
            Change password
          </Button>
        </div>
      </form>
    </Form>
  );
}
