import React from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

interface SetupWrapperProps extends React.ComponentProps<'div'> {
  currentStepIndex: number;
  children: React.ReactNode;
}

const steps = [
  { title: 'Set password', url: '/setup' },
  { title: 'Install Apps & Extensions', url: '/setup/integrations' },
  { title: 'Import Bookmarks', url: '/setup/import' },
];

export const Onboarding = ({ currentStepIndex, children }: SetupWrapperProps) => {
  return (
    <div className="flex min-h-svh w-full items-start justify-center px-3 py-16 text-left">
      <div className={`setup-wrapper flex w-full flex-col items-stretch gap-4 md:w-3xl`}>
        <nav aria-label="Setup progress" className="mb-8 w-full">
          <div className="flex w-full items-center justify-between">
            {steps.map((step, index) => {
              const completed = index < currentStepIndex;
              const current = index === currentStepIndex;
              const label = (
                <>
                  <div
                    className={`mb-2 flex h-8 w-8 items-center justify-center rounded-full ${
                      completed || current ? 'bg-primary text-secondary' : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {completed ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <span className="text-sm font-medium">{index + 1}</span>
                    )}
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-medium">{step.title}</div>
                  </div>
                </>
              );
              return (
                <React.Fragment key={step.url}>
                  {completed && index > 0 ? (
                    <Link to={step.url} className="focus-visible:ring-ring flex flex-col items-center rounded-md focus-visible:ring-2">
                      {label}
                    </Link>
                  ) : (
                    <div aria-current={current ? 'step' : undefined} className={`flex flex-col items-center ${index > currentStepIndex ? 'opacity-50' : ''}`}>
                      {label}
                    </div>
                  )}
                  {index < steps.length - 1 && (
                    <div className={`mx-4 h-px flex-1 ${completed ? 'bg-primary' : 'bg-gray-200'}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </nav>
        {children}
      </div>
    </div>
  );
};
