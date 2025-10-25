import { Logger } from '@nestjs/common';
import { OrdersRepository } from '../../modules/orders/repositories/orders.repository';
import { OrderStatus } from '../../modules/orders/entities/order.entity';
import { User } from '../../modules/auth/entities/user.entity';
import { faker } from '@faker-js/faker';

export class OrdersSeeder {
  private readonly logger = new Logger(OrdersSeeder.name);

  private readonly restaurantIds = Array.from({ length: 20 }, (_, i) =>
    `00000000-0000-0000-0000-0000000000${(i + 1).toString().padStart(2, '0')}`
  );

  private readonly statuses = [
    OrderStatus.PENDING,
    OrderStatus.CONFIRMED,
    OrderStatus.PREPARING,
    OrderStatus.READY,
    OrderStatus.DELIVERED,
    OrderStatus.CANCELLED,
  ];

  async seed(
    ordersRepository: OrdersRepository,
    customers: User[],
    agents: User[],
    count: number = 100000,
  ) {
    this.logger.log(`Seeding ${count.toLocaleString()} orders...`);

    const BATCH_SIZE = 50;
    let ordersCreated = 0;

    for (let batch = 0; batch < count / BATCH_SIZE; batch++) {
      const orderPromises = [];

      for (let i = 0; i < BATCH_SIZE; i++) {
        const customer = customers[Math.floor(Math.random() * customers.length)];
        const agent = Math.random() > 0.3 ? agents[Math.floor(Math.random() * agents.length)] : null;
        const restaurantId = this.restaurantIds[Math.floor(Math.random() * this.restaurantIds.length)];

        const items = this.generateOrderItems();
        const totalPrice = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

        const orderNumber = `ORD-${Date.now()}-${batch.toString().padStart(5, '0')}-${i.toString().padStart(3, '0')}`;

        const orderData = {
          sessionId: `session-${faker.string.uuid()}`,
          customerId: customer.id,
          agentId: agent?.id,
          restaurantId,
          orderNumber,
          items,
          totalPrice: parseFloat(totalPrice.toFixed(2)),
          status: this.statuses[Math.floor(Math.random() * this.statuses.length)],
          currency: 'USD',
          customerPhone: faker.phone.number(),
          deliveryAddress: faker.location.streetAddress(),
          notes: Math.random() > 0.7 ? faker.lorem.sentence() : undefined,
          metadata: {
            source: 'seed',
            createdAt: faker.date.recent({ days: 30 }).toISOString(),
          },
        };

        orderPromises.push(ordersRepository.create(orderData));
      }

      await Promise.all(orderPromises);
      ordersCreated += BATCH_SIZE;

      if (ordersCreated % 5000 === 0) {
        this.logger.log(`Created ${ordersCreated.toLocaleString()} / ${count.toLocaleString()} orders...`);
      }
    }

    this.logger.log(`✓ Created ${ordersCreated.toLocaleString()} orders`);
    return ordersCreated;
  }

  private generateOrderItems() {
    const itemCount = Math.floor(Math.random() * 5) + 1;
    const items = [];

    for (let j = 0; j < itemCount; j++) {
      const price = parseFloat((Math.random() * 50 + 5).toFixed(2));
      const quantity = Math.floor(Math.random() * 3) + 1;
      items.push({
        id: `item-${j}`,
        name: faker.commerce.productName(),
        quantity,
        price,
      });
    }

    return items;
  }
}
