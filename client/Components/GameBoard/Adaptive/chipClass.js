import classNames from 'classnames';
import { gameActionClass } from '../../Site/GameActionButton';

export const chipClass = (quiet) => classNames(gameActionClass(quiet), 'px-2 text-sm');
