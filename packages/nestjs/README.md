# @blossam/nestjs

NestJS decorator adapter for [Blossam](https://www.npmjs.com/package/blossam).

Requires **Node.js 22+**.

## Install

```sh
npm install @blossam/nestjs blossam
```

## Real-Time Usage

Create a shared policy per external dependency and apply `@Resilient(policy)` to async service methods:

```ts
import { Injectable } from '@nestjs/common';
import { Blossam } from 'blossam';
import { Resilient } from '@blossam/nestjs';

const paymentPolicy = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true,
  retry: 3,
  timeout: 3000,
  bulkhead: 20,
  fallback: () => ({ status: 'temporarily_unavailable', cached: true }),
});

@Injectable()
export class PaymentService {
  @Resilient(paymentPolicy)
  async getStatus(orderId: string) {
    const res = await fetch(`https://api.example.com/payments/${orderId}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
}
```

### With NestJS `HttpModule` (`HttpService`)

When you want `AbortSignal` cancellation forwarded to Axios / `HttpService`, call `policy.execute((signal) => ...)` directly:

```ts
import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { Blossam } from 'blossam';

const paymentPolicy = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true,
  retry: 3,
  timeout: 3000,
});

@Injectable()
export class PaymentService {
  constructor(private readonly http: HttpService) {}

  async getStatus(orderId: string) {
    const { data } = await paymentPolicy.execute((signal) =>
      firstValueFrom(
        this.http.get(`https://api.example.com/payments/${orderId}`, { signal })
      )
    );
    return data;
  }
}
```

## TypeScript Exports

- `Resilient(executor)`
- `ResilientExecutor`

See the [core Blossam README](https://github.com/sharmag44/blossam#readme) for full policy options.

## License

MIT
