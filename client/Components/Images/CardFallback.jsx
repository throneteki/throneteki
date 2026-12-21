import React from 'react';
import { CardBlank, CardPreview } from '@agot/card-preview';
import { useGetCardsQuery } from '../../redux/middleware/api';
import { Constants } from '../../constants';

export const failedWatermark = { top: 'Image', middle: 'FAILED', bottom: 'to load' };
export const slowWatermark = { top: 'Image', middle: 'LOADING', bottom: 'slowly' };

const factionWatermark = ({ name }) => {
    const [top, ...rest] = name.split(' ');
    return { top, middle: rest.join(' '), bottom: 'Faction card' };
};

const blankCard = {
    background: 'white',
    boxSizing: 'border-box',
    border: '12px solid white',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    color: '#e5e7eb',
    fontWeight: 700,
    fontSize: 14
};

const BlankFallback = ({ watermark }) => (
    <div className='absolute inset-0 overflow-hidden'>
        <CardBlank styles={{ inner: blankCard }}>
            <span>{watermark.top}</span>
            <span style={{ fontSize: 36, lineHeight: 1 }}>{watermark.middle}</span>
            <span>{watermark.bottom}</span>
        </CardBlank>
    </div>
);

// Mounted only once an image has failed or is slow, so the card list is only fetched when it is needed. Until the
// list arrives the card shows what it showed while loading, not a blank card.
const CardFallback = ({ code, orientation = 'vertical', watermark = failedWatermark, loading }) => {
    const isBack = code?.startsWith('cardback');
    const faction = Constants.Factions.find((each) => each.value === code);
    const { data: cards, isLoading } = useGetCardsQuery({}, { skip: isBack || !!faction });
    const card = cards?.[code];

    if (faction) {
        return <BlankFallback watermark={factionWatermark(faction)} />;
    }

    if (!card) {
        return isLoading && loading ? loading : <BlankFallback watermark={watermark} />;
    }

    return (
        <div className='absolute inset-0 overflow-hidden'>
            <CardPreview card={{ ...card, watermark }} orientation={orientation} />
        </div>
    );
};

export default CardFallback;
