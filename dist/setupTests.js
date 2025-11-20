// Global test setup - this runs before all tests
import dotenv from 'dotenv';
import path from 'path';
// Load test environment variables
dotenv.config({ path: path.resolve(process.cwd(), '.env.test') });
process.env.NODE_ENV = 'test';
beforeAll(() => {
    // Setup runs before all tests
});
afterAll(async () => {
    // Clean up after all tests
});
//# sourceMappingURL=setupTests.js.map