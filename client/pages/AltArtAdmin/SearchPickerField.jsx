import React, { useMemo, useState } from 'react';
import { ComboBox, Description, Input, Label, ListBox } from '@heroui/react';

import { MatchLimit, matchItems } from '../../Components/AltArts/altArtFormat';

const SearchPickerField = ({
    label,
    items,
    selectedKey,
    onSelectionChange,
    placeholder,
    isRequired,
    isDisabled,
    className
}) => {
    const selected = useMemo(
        () => items.find((item) => item.id === selectedKey),
        [items, selectedKey]
    );
    const [inputValue, setInputValue] = useState(selected?.label ?? '');
    const isBrowsing = !selected || inputValue !== selected.label;
    const canOpen = items.length <= MatchLimit || (isBrowsing && inputValue.trim().length >= 2);

    const matches = useMemo(() => {
        const found = matchItems(items, isBrowsing ? inputValue : '');
        // The selected item stays in the list, or the combo box clears the input on blur
        return selected && !found.includes(selected) ? [selected, ...found] : found;
    }, [items, inputValue, isBrowsing, selected]);

    return (
        <ComboBox
            className={className ?? 'flex flex-col gap-1'}
            items={matches}
            inputValue={inputValue}
            menuTrigger='focus'
            onInputChange={(value) => {
                setInputValue(value);
                if (!value) {
                    onSelectionChange(null);
                }
            }}
            selectedKey={selectedKey ?? null}
            onSelectionChange={(key) => {
                const item = items.find((candidate) => candidate.id === key);
                setInputValue(item?.label ?? '');
                onSelectionChange(key ?? null);
            }}
            isRequired={isRequired}
            isDisabled={isDisabled}
        >
            <Label className='text-sm text-ink-dim'>{label}</Label>
            <ComboBox.InputGroup>
                <Input placeholder={placeholder} />
                {/* Kept mounted: adding it while typing remounts the input, which loses focus */}
                <ComboBox.Trigger
                    isDisabled={!canOpen}
                    className={canOpen ? undefined : 'invisible'}
                />
            </ComboBox.InputGroup>
            {items.length > MatchLimit && (
                <Description className='text-sm text-ink-faint'>
                    Type at least two letters to search
                </Description>
            )}
            <ComboBox.Popover>
                <ListBox>
                    {(item) => (
                        <ListBox.Item id={item.id} textValue={item.label}>
                            {item.label}
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    )}
                </ListBox>
            </ComboBox.Popover>
        </ComboBox>
    );
};

export default SearchPickerField;
