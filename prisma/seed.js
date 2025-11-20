import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
async function main() {
    console.log("🌱 Starting database seed...");
    // Clear existing data (order matters due to foreign keys)
    await prisma.comment.deleteMany();
    await prisma.review.deleteMany();
    await prisma.savedPlace.deleteMany();
    await prisma.event.deleteMany();
    await prisma.guidedTour.deleteMany();
    await prisma.route.deleteMany();
    await prisma.place.deleteMany();
    await prisma.user.deleteMany();
    // Create test users
    const user1 = await prisma.user.create({
        data: {
            email: "leonardo@example.com",
            password_hash: "$2b$10$placeholder_hash_leonardo", // In real app, use bcrypt
            name: "Leonardo",
            bio: "Nature lover and travel enthusiast",
            privacy_setting: "public",
        },
    });
    const user2 = await prisma.user.create({
        data: {
            email: "sarah@example.com",
            password_hash: "$2b$10$placeholder_hash_sarah",
            name: "Sarah",
            bio: "Eco-conscious traveller",
            privacy_setting: "public",
        },
    });
    console.log("✅ Users created:", { user1: user1.id, user2: user2.id });
    // Create test places (< 50 for MVP)
    const places = await Promise.all([
        prisma.place.create({
            data: {
                name: "Niladri Reservoir",
                description: "Beautiful mountain lake surrounded by lush greenery",
                coordinates: JSON.stringify({ lat: 34.05, lon: -118.24 }),
                difficulty: "easy",
                accessibility_notes: "Well-maintained paths, accessible by car",
                sustainability_score: 85,
                safety_warnings: "Watch for slippery rocks near water",
                facilities: JSON.stringify({ restrooms: true, parking: true, water: true }),
            },
        }),
        prisma.place.create({
            data: {
                name: "Darma Reservoir",
                description: "Scenic dam and water sports destination",
                coordinates: JSON.stringify({ lat: 34.06, lon: -118.25 }),
                difficulty: "moderate",
                accessibility_notes: "Hiking trails available",
                sustainability_score: 75,
                facilities: JSON.stringify({ restrooms: true, parking: true, water: false }),
            },
        }),
        prisma.place.create({
            data: {
                name: "Alpine Summit",
                description: "High-altitude mountain peak with panoramic views",
                coordinates: JSON.stringify({ lat: 40.72, lon: -104.99 }),
                difficulty: "hard",
                accessibility_notes: "Advanced mountaineering required",
                sustainability_score: 90,
                safety_warnings: "Extreme weather possible, requires experience",
            },
        }),
        prisma.place.create({
            data: {
                name: "Tropical Forest Reserve",
                description: "Biodiverse rainforest with exotic wildlife",
                coordinates: JSON.stringify({ lat: 9.14, lon: -79.52 }),
                difficulty: "moderate",
                accessibility_notes: "Guided tours recommended",
                sustainability_score: 95,
                facilities: JSON.stringify({ restrooms: false, parking: true, water: true }),
            },
        }),
        prisma.place.create({
            data: {
                name: "Coastal Cliffs",
                description: "Dramatic sea cliffs with hiking trails",
                coordinates: JSON.stringify({ lat: 51.54, lon: -1.81 }),
                difficulty: "easy",
                accessibility_notes: "Paved walkways and viewpoints",
                sustainability_score: 80,
                facilities: JSON.stringify({ restrooms: true, parking: true, water: true }),
            },
        }),
    ]);
    console.log("✅ Places created:", places.length);
    // Create test routes
    const route1 = await prisma.route.create({
        data: {
            place_id: places[0].id,
            name: "Niladri Lakeside Trail",
            description: "Easy 5km trail around the lake with scenic viewpoints",
            distance_km: 5.0,
            estimated_duration_hours: 2.0,
            difficulty: "easy",
            waypoints: JSON.stringify([
                { lat: 34.05, lon: -118.24 },
                { lat: 34.051, lon: -118.241 },
                { lat: 34.052, lon: -118.242 },
            ]),
            seasonal_notes: "Best in spring and autumn",
        },
    });
    const route2 = await prisma.route.create({
        data: {
            place_id: places[2].id,
            name: "Alpine Summit Ascent",
            description: "Challenging 15km mountain climbing route",
            distance_km: 15.0,
            estimated_duration_hours: 8.0,
            difficulty: "hard",
            seasonal_notes: "Only accessible June-September",
        },
    });
    console.log("✅ Routes created");
    // Create test guided tours
    const tour1 = await prisma.guidedTour.create({
        data: {
            place_id: places[3].id,
            name: "Rainforest Exploration Tour",
            guide_id: user1.id,
            description: "Professional naturalist-guided tour through the rainforest",
            max_capacity: 15,
            price_cents: 9999, // $99.99
        },
    });
    console.log("✅ Guided tours created");
    // Create test events
    const event1 = await prisma.event.create({
        data: {
            name: "Niladri Reservoir Meetup",
            description: "Monthly gathering for nature enthusiasts",
            organiser_id: user1.id,
            place_id: places[0].id,
            start_time: new Date("2025-12-15T10:00:00Z"),
            end_time: new Date("2025-12-15T14:00:00Z"),
            coordinates: JSON.stringify({ lat: 34.05, lon: -118.24 }),
            capacity: 30,
        },
    });
    const event2 = await prisma.event.create({
        data: {
            name: "Coastal Cliffs Guided Walk",
            description: "Expert-led walk along the dramatic cliffs",
            organiser_id: user2.id,
            place_id: places[4].id,
            start_time: new Date("2025-12-20T14:00:00Z"),
            end_time: new Date("2025-12-20T16:30:00Z"),
            coordinates: JSON.stringify({ lat: 51.54, lon: -1.81 }),
            capacity: 20,
        },
    });
    console.log("✅ Events created");
    // Create test reviews
    await prisma.review.create({
        data: {
            user_id: user1.id,
            place_id: places[0].id,
            rating: 5,
            text: "Amazing views and peaceful atmosphere. Highly recommended!",
            visibility: "public",
        },
    });
    await prisma.review.create({
        data: {
            user_id: user2.id,
            place_id: places[0].id,
            rating: 4,
            text: "Great location, could use more facilities",
            visibility: "public",
        },
    });
    await prisma.review.create({
        data: {
            user_id: user1.id,
            place_id: places[2].id,
            rating: 5,
            text: "Incredible summit views but very challenging hike",
            visibility: "public",
        },
    });
    console.log("✅ Reviews created");
    // Create test saved places (bookmarks)
    await prisma.savedPlace.create({
        data: {
            user_id: user1.id,
            place_id: places[0].id,
        },
    });
    await prisma.savedPlace.create({
        data: {
            user_id: user2.id,
            place_id: places[3].id,
        },
    });
    console.log("✅ Saved places created");
    // Create test comments
    await prisma.comment.create({
        data: {
            user_id: user2.id,
            place_id: places[0].id,
            text: "Tip: Go early in the morning to avoid crowds",
            visibility: "public",
        },
    });
    console.log("✅ Database seed completed successfully!");
}
main()
    .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map