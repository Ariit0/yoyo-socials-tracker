import React from 'react';
import Typography from '../atoms/Typography';
import List from '../molecules/List';
import { DrinkSocial } from '../../types';

export interface DrinkSocialListItem extends DrinkSocial {
  upcoming: boolean;
}

interface DrinkSocialListProps {
  /** Upcoming first (soonest first), then past (most recent first). */
  socials: DrinkSocialListItem[];
  onOpen: (socialId: string) => void;
}

const muted: React.CSSProperties = { color: 'var(--color-text-secondary)', fontSize: '0.85rem' };
/** Paid / to pay / to make: one size and weight, told apart by colour. */
const status = (colorVar: string): React.CSSProperties => ({ color: `var(${colorVar})`, fontSize: '0.85rem', fontWeight: 600 });

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One social's drinks at a glance: menu size, who has paid, what's left to make. No money. */
const Summary: React.FC<{ social: DrinkSocialListItem }> = ({ social }) => {
  const d = social.drinks;
  if (d.menuItems === 0) return <Typography variant="span" style={muted}>No menu yet</Typography>;
  // Spans only: this sits inside the row's <button>.
  return (
    <Typography variant="span" className="drink-social-stats">
      <Typography variant="span" style={muted}>{plural(d.menuItems, 'item')} on menu</Typography>
      {d.people === 0 ? (
        <Typography variant="span" style={muted}>No orders yet</Typography>
      ) : (
        <>
          <Typography variant="span" style={{ fontSize: '0.85rem' }}>
            {plural(d.drinksOrdered, 'drink')} · {plural(d.people, 'person', 'people')}
          </Typography>
          <Typography variant="span" style={status('--color-success')}>{d.peoplePaid} paid</Typography>
          {d.peopleToPay > 0 && (
            <Typography variant="span" style={status('--color-danger')}>{d.peopleToPay} to pay</Typography>
          )}
          {d.drinksToMake > 0 && (
            <Typography variant="span" style={status('--color-warning')}>{d.drinksToMake} to make</Typography>
          )}
        </>
      )}
    </Typography>
  );
};

/** Socials for the drinks tab, grouped into upcoming and past; click a row to open that social. */
const DrinkSocialList: React.FC<DrinkSocialListProps> = ({ socials, onOpen }) => {
  if (socials.length === 0) {
    return <Typography style={muted}>No socials yet.</Typography>;
  }
  return (
    <List>
      {socials.map((social, i) => (
        <React.Fragment key={social.id}>
          {(i === 0 || socials[i - 1].upcoming !== social.upcoming) && (
            <List.Header first={i === 0} count={socials.filter((s) => s.upcoming === social.upcoming).length}>
              {social.upcoming ? 'Upcoming' : 'Past'}
            </List.Header>
          )}
          <List.Item className="drink-social-row" title={`Open ${social.name}`} onClick={() => onOpen(social.id)}>
            <Typography variant="span" className="drink-social-name">
              <Typography variant="span" style={{ fontWeight: 600 }}>{social.name}</Typography>
              <Typography variant="span" style={muted}>{social.date}</Typography>
            </Typography>
            <Summary social={social} />
          </List.Item>
        </React.Fragment>
      ))}
    </List>
  );
};

export default DrinkSocialList;
