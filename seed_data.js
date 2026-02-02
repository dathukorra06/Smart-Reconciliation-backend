const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./src/models/User');
const UploadJob = require('./src/models/UploadJob');
const Record = require('./src/models/Record');
const ReconciliationResult = require('./src/models/ReconciliationResult');

dotenv.config();

const seedData = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        // Clear existing data
        await ReconciliationResult.deleteMany({});
        await Record.deleteMany({});
        await UploadJob.deleteMany({});

        // 1. Get or Create User
        let user = await User.findOne({ email: 'admin@example.com' });
        if (!user) {
            console.log('Please create a user first or log in.');
            // Try to find ANY user to attach the job to, otherwise fail gracefully
            user = await User.findOne({});
            if (!user) {
                console.error('No users found. Please register a user via the app first.');
                process.exit(1);
            }
        }
        console.log(`Using user: ${user.email} (${user._id})`);

        // 2. Create Upload Job
        const uploadJob = await UploadJob.create({
            fileName: 'sample_transactions_jan2026.csv',
            uploadedBy: user._id,
            status: 'completed',
            totalRecords: 10,
            processedRecords: 10,
            fileHash: 'dummy_hash_' + Date.now(),
            fileType: 'csv',
            fileSize: 1024
        });
        console.log(`Created Upload Job: ${uploadJob._id}`);

        // 3. Create Records and Results
        const records = [];
        const results = [];

        // Case 1: Exact Match
        const r1_sys = await Record.create({
            transactionId: 'TXN-001',
            amount: 100.00,
            referenceNumber: 'REF-001',
            date: new Date('2026-01-01'),
            isSystemRecord: true,
            status: 'reconciled'
        });
        const r1_up = await Record.create({
            transactionId: 'TXN-001',
            amount: 100.00,
            referenceNumber: 'REF-001',
            date: new Date('2026-01-01'),
            isSystemRecord: false,
            uploadJobId: uploadJob._id,
            status: 'reconciled'
        });

        results.push({
            uploadJobId: uploadJob._id,
            uploadedRecordId: r1_up._id,
            systemRecordId: r1_sys._id,
            matchStatus: 'matched',
            variancePercentage: 0,
            notes: 'Auto-matched exactly'
        });

        // Case 2: Partial Match (Tiny amount diff)
        const r2_sys = await Record.create({
            transactionId: 'TXN-002',
            amount: 500.00,
            referenceNumber: 'REF-002',
            date: new Date('2026-01-02'),
            isSystemRecord: true,
            status: 'reconciled'
        });
        const r2_up = await Record.create({
            transactionId: 'TXN-002-UPD',
            amount: 500.05,
            referenceNumber: 'REF-002',
            date: new Date('2026-01-02'),
            isSystemRecord: false,
            uploadJobId: uploadJob._id,
            status: 'reconciled'
        });

        results.push({
            uploadJobId: uploadJob._id,
            uploadedRecordId: r2_up._id,
            systemRecordId: r2_sys._id,
            matchStatus: 'partially_matched',
            variancePercentage: 0.01,
            mismatchedFields: ['amount', 'transactionId'],
            notes: 'Small variance in amount'
        });

        // Case 3: Not Matched (Different IDs/Amounts)
        const r3_sys = await Record.create({
            transactionId: 'TXN-003',
            amount: 1000.00,
            referenceNumber: 'REF-003',
            date: new Date('2026-01-03'),
            isSystemRecord: true,
            status: 'unreconciled'
        });
        const r3_up = await Record.create({
            transactionId: 'TXN-003-ERR',
            amount: 950.00,
            referenceNumber: 'REF-003-ERR',
            date: new Date('2026-01-15'), // Date mismatch too
            isSystemRecord: false,
            uploadJobId: uploadJob._id,
            status: 'unreconciled'
        });

        // Linking them just for display in results even if "not matched" logic usually implies they aren't paired.
        // In a real system, "Not Matched" might mean one side is missing. 
        // For the results table, currently it assumes pairs. Let's create a "forced" pair for display purposes.
        results.push({
            uploadJobId: uploadJob._id,
            uploadedRecordId: r3_up._id,
            systemRecordId: r3_sys._id,
            matchStatus: 'not_matched',
            variancePercentage: 5.0,
            mismatchedFields: ['transactionId', 'amount', 'referenceNumber', 'date'],
            notes: 'Manual review required'
        });

        // Case 4: Duplicate
        const r4_sys = await Record.create({
            transactionId: 'TXN-004',
            amount: 250.00,
            referenceNumber: 'REF-004',
            date: new Date('2026-01-04'),
            isSystemRecord: true,
            status: 'reconciled'
        });
        const r4_up = await Record.create({
            transactionId: 'TXN-004',
            amount: 250.00,
            referenceNumber: 'REF-004',
            date: new Date('2026-01-04'),
            isSystemRecord: false,
            uploadJobId: uploadJob._id,
            status: 'reconciled' // Duplicate logic usually complex, simplest here
        });

        results.push({
            uploadJobId: uploadJob._id,
            uploadedRecordId: r4_up._id,
            systemRecordId: r4_sys._id,
            matchStatus: 'duplicate',
            variancePercentage: 0,
            notes: 'Duplicate entry detected'
        });

        await ReconciliationResult.insertMany(results);
        console.log(`Seeded ${results.length} reconciliation results.`);

        process.exit(0);
    } catch (error) {
        console.error('Seeding error:', error);
        process.exit(1);
    }
};

seedData();
