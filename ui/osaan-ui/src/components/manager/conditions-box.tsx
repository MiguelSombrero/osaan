'use client';

import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/layout/icon';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { ConditionList, type Condition } from './condition-list';

interface ConditionsBoxProps {
  /** The page owns the conditions, so that a subscription can be loaded into the box */
  conditions: Condition[];
  onChange: (conditions: Condition[]) => void;
  onSearch: (conditions: Condition[]) => void;
  onSubscribe: (conditions: Condition[]) => void;
  /** The conditions are a subscription already */
  subscribed?: boolean;
  isLoading?: boolean;
  isSubscribing?: boolean;
}

function ConditionsBox({
  conditions,
  onChange,
  onSearch,
  onSubscribe,
  subscribed,
  isLoading,
  isSubscribing,
}: ConditionsBoxProps) {
  const { t } = useTranslation();

  return (
    <div>
      <ConditionList conditions={conditions} onChange={onChange} />

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={conditions.length === 0}
          loading={isLoading}
          onClick={() => onSearch(conditions)}
        >
          {t('searchEmployees')}
        </Button>
        {/* Not `disabled` once subscribed or while subscribing: a disabled button drops the focus */}
        <Button
          type="button"
          variant="secondary"
          size="md"
          disabled={conditions.length === 0}
          aria-disabled={subscribed || isSubscribing ? true : undefined}
          onClick={() => {
            if (conditions.length > 0 && !subscribed && !isSubscribing) onSubscribe(conditions);
          }}
          className={cn(subscribed && 'cursor-default hover:bg-surface')}
          leftIcon={subscribed ? <Icon name="check" className="h-4 w-4" /> : undefined}
        >
          {t(subscribed ? 'subscribed' : 'subscribeSearch')}
        </Button>
      </div>
    </div>
  );
}

export { ConditionsBox };
export type { Condition };
