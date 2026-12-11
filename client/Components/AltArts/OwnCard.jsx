import React from 'react';
import CardImage from '../Images/CardImage';
import CardHoverable from '../Images/CardHoverable';
import { useOwnArt } from './useAltArts';

// Cards on the player's own screens (their decks) show the art they use in games
export const OwnCardImage = (props) => <CardImage {...props} art={useOwnArt(props.code)} />;

export const OwnCardHoverable = (props) => <CardHoverable {...props} art={useOwnArt(props.code)} />;
