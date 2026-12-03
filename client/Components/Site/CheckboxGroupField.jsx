import React from 'react';
import { Checkbox, CheckboxGroup, Label } from '@heroui/react';
import classNames from 'classnames';

const CheckboxGroupField = ({ label, value, onChange, options, className }) => (
    <CheckboxGroup
        value={value}
        onChange={onChange}
        className={classNames('flex flex-col gap-2', className)}
    >
        <Label className='text-sm text-ink-dim'>{label}</Label>
        <div className='flex flex-wrap gap-x-5 gap-y-2'>
            {options.map((option) => (
                <Checkbox key={option.value} value={option.value}>
                    <Checkbox.Content className='flex items-center gap-2'>
                        <Checkbox.Control>
                            <Checkbox.Indicator />
                        </Checkbox.Control>
                        {option.label}
                    </Checkbox.Content>
                </Checkbox>
            ))}
        </div>
    </CheckboxGroup>
);

export default CheckboxGroupField;
