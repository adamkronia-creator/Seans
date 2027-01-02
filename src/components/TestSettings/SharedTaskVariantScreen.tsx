import { useEffect, useState } from 'react';
import { importTaskVariantLink } from '../../data/taskVariantLinks';
import { replace } from '../../router';
import IconLink from '../../assets/icons/solar/link.svg?react';
import { Chip } from '../Chip/Chip';
import { EmptyState } from '../EmptyState/EmptyState';
import { ScreenSkeleton } from '../Skeleton/Skeleton';

export function SharedTaskVariantScreen({ token }: { token: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void importTaskVariantLink(token).then(
      ({ id }) => { if (active) replace(`/tasks/${id}`); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [token]);

  if (!failed) return <ScreenSkeleton />;
  return (
    <section className="test-settings">
      <EmptyState scene="links" icon={<IconLink />} title="Не удалось открыть вариант задания" text="Проверьте, что ссылка скопирована полностью.">
        <Chip active onClick={() => replace('/tasks/')}>К заданиям</Chip>
      </EmptyState>
    </section>
  );
}
