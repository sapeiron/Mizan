import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

/**
 * Android has no combined date+time picker (mode="datetime" crashes on
 * dismiss), so open the date dialog, then the time dialog.
 * Resolves with the chosen moment, or null if either dialog is cancelled.
 */
export const pickDateTimeAndroid = (initial: Date, minimumDate?: Date): Promise<Date | null> =>
    new Promise(resolve => {
        DateTimePickerAndroid.open({
            value: initial,
            mode: 'date',
            minimumDate,
            onChange: (dateEvent, date) => {
                if (dateEvent.type !== 'set' || !date) {
                    resolve(null);
                    return;
                }
                DateTimePickerAndroid.open({
                    value: date,
                    mode: 'time',
                    is24Hour: true,
                    // Returned value keeps the date picked above
                    onChange: (timeEvent, dateTime) => {
                        resolve(timeEvent.type === 'set' && dateTime ? dateTime : null);
                    },
                });
            },
        });
    });
