import { runRepositoryContract } from './contract.ts';
import { createMemoryRepositories } from './memory.ts';

runRepositoryContract('memory', async () => createMemoryRepositories());
