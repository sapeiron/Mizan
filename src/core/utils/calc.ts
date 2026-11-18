// Pure calculator logic (no RN imports, so it can be tested with plain Node).
// Expressions are kept as text with Turkish decimal commas and the display
// operators + − × ÷ and a postfix %, e.g. "1.250,5×12−3%".

export const OPERATORS = ['+', '−', '×', '÷'] as const;
type Operator = (typeof OPERATORS)[number];

const isOperator = (ch: string): ch is Operator => (OPERATORS as readonly string[]).includes(ch);

/** The number currently being typed (after the last operator). */
const lastNumber = (expr: string): string => {
    const parts = expr.split(/[+−×÷]/);
    return parts[parts.length - 1];
};

/** Appends a key to the expression, ignoring keys that would make it invalid. */
export const pressKey = (expr: string, key: string): string => {
    const last = expr.slice(-1);
    if (/^\d+$/.test(key)) {
        if (last === '%') return expr; // a number cannot follow a percent directly
        if (lastNumber(expr) === '0') return expr.slice(0, -1) + key; // no leading zeros
        return expr + key;
    }
    if (key === ',') {
        if (last === '%') return expr;
        if (lastNumber(expr).includes(',')) return expr;
        return expr === '' || isOperator(last) ? expr + '0,' : expr + ',';
    }
    if (key === '%') {
        return /[\d]$/.test(expr) ? expr + '%' : expr;
    }
    if (isOperator(key)) {
        if (expr === '') return key === '−' ? '−' : expr; // only a minus can start
        if (isOperator(last) || last === ',') return expr === '−' ? expr : expr.slice(0, -1) + key;
        return expr + key;
    }
    return expr;
};

export const backspace = (expr: string): string => expr.slice(0, -1);

/**
 * Evaluates the expression with × ÷ before + −. "x%" is x/100. Returns null
 * when it is incomplete (e.g. ends with an operator) or divides by zero.
 */
export const evaluate = (expr: string): number | null => {
    if (expr === '' || expr === '−') return null;
    // Tokenize: optional leading minus, numbers (with % suffix), operators
    const tokens: (number | Operator)[] = [];
    let i = 0;
    let sign = 1;
    if (expr[0] === '−') {
        sign = -1;
        i = 1;
    }
    while (i < expr.length) {
        const match = /^(\d+(?:,\d*)?)(%?)/.exec(expr.slice(i));
        if (!match) return null;
        let value = Number(match[1].replace(',', '.'));
        if (match[2]) value /= 100;
        tokens.push(sign * value);
        sign = 1;
        i += match[0].length;
        if (i >= expr.length) break;
        const op = expr[i];
        if (!isOperator(op)) return null;
        tokens.push(op);
        i++;
        if (i >= expr.length) return null; // ends with an operator
    }

    // × and ÷ first
    const sums: (number | Operator)[] = [tokens[0]];
    for (let k = 1; k < tokens.length; k += 2) {
        const op = tokens[k] as Operator;
        const value = tokens[k + 1] as number;
        if (op === '×' || op === '÷') {
            const left = sums.pop() as number;
            if (op === '÷' && value === 0) return null;
            sums.push(op === '×' ? left * value : left / value);
        } else {
            sums.push(op, value);
        }
    }
    let result = sums[0] as number;
    for (let k = 1; k < sums.length; k += 2) {
        result = sums[k] === '+' ? result + (sums[k + 1] as number) : result - (sums[k + 1] as number);
    }
    // Hide float noise (0.1 + 0.2)
    return Math.round(result * 1e8) / 1e8;
};

/** Number -> expression text ("1250.5" -> "1250,5"), used after "=". */
export const toExpression = (value: number): string => {
    const text = String(Math.abs(value)).replace('.', ',');
    // Exponent notation cannot be edited further; start over instead
    if (text.includes('e')) return '';
    return (value < 0 ? '−' : '') + text;
};
