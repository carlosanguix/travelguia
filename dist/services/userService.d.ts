/**
 * Hash a password using bcrypt
 */
export declare const hashPassword: (password: string) => Promise<string>;
/**
 * Compare password with hash
 */
export declare const verifyPassword: (password: string, hash: string) => Promise<boolean>;
/**
 * Register a new user
 * Throws if email already exists
 */
export declare const registerUser: (email: string, password: string, name?: string) => Promise<{
    id: string;
    email: string;
    name: string;
    created_at: Date;
}>;
/**
 * Login user with email and password
 * Returns user if credentials are valid
 */
export declare const loginUser: (email: string, password: string) => Promise<{
    id: string;
    email: string;
    name: string;
    created_at: Date;
}>;
/**
 * Get user by ID
 */
export declare const getUserById: (userId: string) => Promise<{
    id: string;
    email: string;
    name: string;
    bio: string | null;
    profile_photo_url: string | null;
    privacy_setting: string;
    created_at: Date;
    updated_at: Date;
}>;
/**
 * Update user profile
 */
export declare const updateUserProfile: (userId: string, data: {
    name?: string;
    bio?: string;
    profile_photo_url?: string;
    privacy_setting?: string;
}) => Promise<{
    id: string;
    email: string;
    name: string;
    bio: string | null;
    profile_photo_url: string | null;
    privacy_setting: string;
    updated_at: Date;
}>;
//# sourceMappingURL=userService.d.ts.map