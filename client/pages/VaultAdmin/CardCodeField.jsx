import React, { useMemo, useState } from 'react';
import { ComboBox, Description, Input, Label, ListBox } from '@heroui/react';

import { matchCardItems } from '../../Components/Vault/vaultFormat';

const CardCodeField = ({ label, items, selectedKey, onSelectionChange, isRequired }) => {
    const selected = useMemo(
        () => items.find((item) => item.id === selectedKey),
        [items, selectedKey]
    );
    const [inputValue, setInputValue] = useState(selected?.label ?? '');
    const isBrowsing = !selected || inputValue !== selected.label;

    const matches = useMemo(() => {
        const found = isBrowsing ? matchCardItems(items, inputValue) : [];
        // The selected card stays in the list, or the combo box clears the input on blur
        return selected && !found.includes(selected) ? [selected, ...found] : found;
    }, [items, inputValue, isBrowsing, selected]);

    return (
        <ComboBox
            className='flex flex-col gap-1'
            items={matches}
            inputValue={inputValue}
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
        >
            <Label className='text-sm text-ink-dim'>{label}</Label>
            <ComboBox.InputGroup>
                <Input placeholder='Type a card name' />
            </ComboBox.InputGroup>
            <Description className='text-sm text-ink-faint'>
                Type at least two letters of the name
            </Description>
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

export default CardCodeField;
