import React from 'react';
import CardImage from '../Images/CardImage';
import CardHoverable from '../Images/CardHoverable';
import { useOwnArt } from './useAltArts';

export const OwnCardImage = (props) => <CardImage {...props} art={useOwnArt(props.code)} />;

export const OwnCardHoverable = (props) => <CardHoverable {...props} art={useOwnArt(props.code)} />;
