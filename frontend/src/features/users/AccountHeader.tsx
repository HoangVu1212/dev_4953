import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import styles from './Users.module.css';

export function AccountHeader({
  icon: Icon,
  title,
  description,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  actions: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div className={styles.headingIdentity}>
        <span className={styles.headingIcon} aria-hidden="true">
          <Icon size={23} strokeWidth={1.75} />
        </span>
        <div>
          <h1>{title}</h1>
          <div className={styles.headingDescription}>{description}</div>
        </div>
      </div>
      <div className="actions">{actions}</div>
    </header>
  );
}
