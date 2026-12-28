import {reportError} from '@/lib/report-error';

window.addEventListener('error', (event) => reportError(event.error));
window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
