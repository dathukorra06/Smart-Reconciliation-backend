
async function testRegistration() {
    try {
        console.log('Attempting to register new analyst...');
        const email = `test_analyst_${Date.now()}@example.com`;

        const response = await fetch('http://localhost:5000/api/auth/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                name: 'Test Analyst',
                email: email,
                password: 'password123',
                role: 'analyst'
            })
        });

        const data = await response.json();
        console.log('Response Status:', response.status);
        console.log('Response Body:', data);

        if (data.success) {
            console.log('SUCCESS: Analyst registered.');
        } else {
            console.log('FAILED: Registration not successful.');
        }
    } catch (error) {
        console.error('ERROR:', error);
    }
}

testRegistration();
