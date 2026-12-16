// Placed in src/platform/http/: a technical folder imports a business area.
import { PaymentsService } from '../../areas/payments';

export const platformKnowsPayments = PaymentsService.name;
