
import prisma from "../config/prisma.js";

// =====================================================
// HELPER FUNCTIONS
// =====================================================

// Verify that a user is an active member of an organization.
const isActiveOrganizationMember = async (
    userId,
    organizationId,
    db = prisma
) => {
    if (!userId || !organizationId) return false;

    const membership = await db.organizationMember.findUnique({
        where: {
            userId_organizationId: {
                userId,
                organizationId,
            },
        },
        select: {
            status: true,
        },
    });

    return membership?.status === "ACTIVE";
};

// Verify that an assigned user is an active organization member.
const validateAssignee = async (
    assignedToId,
    organizationId,
    db = prisma
) => {
    if (!assignedToId) return true;

    const user = await db.user.findUnique({
        where: { id: assignedToId },
        select: {
            id: true,
            isActive: true,
        },
    });

    if (!user || !user.isActive) return false;

    return isActiveOrganizationMember(
        assignedToId,
        organizationId,
        db
    );
};

// Standard ticket response relations.
const ticketInclude = {
    customer: {
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            company: true,
        },
    },
    createdBy: {
        select: {
            id: true,
            name: true,
            email: true,
        },
    },
    assignedTo: {
        select: {
            id: true,
            name: true,
            email: true,
        },
    },
};

// =====================================================
// 1. CREATE TICKET
// =====================================================

export const createTicket = async (req, res) => {
    try {
        const {
            organizationId,
            customer,
            subject,
            description,
            priority,
            category,
            assignedToId,
            tags,
        } = req.body;

        const createdById = req.user?.id;

        if (!createdById) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        // Verify organization membership.
        const creatorIsMember = await isActiveOrganizationMember(
            createdById,
            organizationId
        );

        if (!creatorIsMember) {
            return res.status(403).json({
                success: false,
                message: "You are not an active member of this organization",
            });
        }

        // Validate assigned agent.
        if (assignedToId) {
            const validAssignee = await validateAssignee(
                assignedToId,
                organizationId
            );

            if (!validAssignee) {
                return res.status(400).json({
                    success: false,
                    message: "Assigned user is not an active organization member",
                });
            }
        }

        const normalizedEmail = customer.email.trim().toLowerCase();

        // Create customer and ticket atomically.
        const ticket = await prisma.$transaction(async (tx) => {
            const customerRecord = await tx.customer.upsert({
                where: {
                    organizationId_email: {
                        organizationId,
                        email: normalizedEmail,
                    },
                },
                update: {},
                create: {
                    organizationId,
                    name: customer.name,
                    email: normalizedEmail,
                    phone: customer.phone || null,
                    company: customer.company || null,
                },
            });

            const newTicket = await tx.ticket.create({
                data: {
                    organizationId,
                    customerId: customerRecord.id,
                    createdById,
                    assignedToId: assignedToId || null,
                    subject: subject.trim(),
                    description: description.trim(),
                    priority: priority || "MEDIUM",
                    category: category || null,
                    tags: tags || [],
                },
                include: ticketInclude,
            });

            return newTicket;
        });

        return res.status(201).json({
            success: true,
            message: "Ticket created successfully",
            data: ticket,
        });

    } catch (error) {
        console.error("Create ticket error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create ticket",
        });
    }
};

// =====================================================
// 2. GET ALL TICKETS
// =====================================================

export const getTickets = async (req, res) => {
    try {
        const { organizationId } = req.query;

        const {
            status,
            priority,
            category,
            assignedToId,
            customerId,
            search,
            page = 1,
            limit = 10,
            sortBy = "createdAt",
            order = "desc",
        } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: "Organization ID is required",
            });
        }

        const isMember = await isActiveOrganizationMember(
            req.user.id,
            organizationId
        );

        if (!isMember) {
            return res.status(403).json({
                success: false,
                message: "You are not an active member of this organization",
            });
        }

        const pageNumber = Math.max(1, Number(page));
        const pageSize = Math.min(100, Math.max(1, Number(limit)));

        const allowedSortFields = [
            "createdAt",
            "updatedAt",
            "subject",
            "priority",
            "status",
        ];

        const safeSortBy = allowedSortFields.includes(sortBy)
            ? sortBy
            : "createdAt";

        const safeOrder = order === "asc" ? "asc" : "desc";

        const where = {
            organizationId,

            ...(status && { status }),
            ...(priority && { priority }),
            ...(category && { category }),
            ...(assignedToId && { assignedToId }),
            ...(customerId && { customerId }),

            ...(search && {
                OR: [
                    {
                        subject: {
                            contains: search,
                            mode: "insensitive",
                        },
                    },
                    {
                        description: {
                            contains: search,
                            mode: "insensitive",
                        },
                    },
                    {
                        customer: {
                            name: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                    },
                    {
                        customer: {
                            email: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                    },
                ],
            }),
        };

        const [tickets, totalTickets] = await prisma.$transaction([
            prisma.ticket.findMany({
                where,
                include: ticketInclude,
                orderBy: {
                    [safeSortBy]: safeOrder,
                },
                skip: (pageNumber - 1) * pageSize,
                take: pageSize,
            }),

            prisma.ticket.count({ where }),
        ]);

        return res.status(200).json({
            success: true,
            message: "Tickets fetched successfully",
            data: {
                tickets,
                pagination: {
                    currentPage: pageNumber,
                    totalPages: Math.ceil(totalTickets / pageSize),
                    totalTickets,
                    pageSize,
                    hasNextPage: pageNumber * pageSize < totalTickets,
                    hasPreviousPage: pageNumber > 1,
                },
            },
        });

    } catch (error) {
        console.error("Get tickets error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch tickets",
        });
    }
};

// =====================================================
// 3. GET SINGLE TICKET
// =====================================================

export const getSingleTicket = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: "Organization ID is required",
            });
        }

        const isMember = await isActiveOrganizationMember(
            req.user.id,
            organizationId
        );

        if (!isMember) {
            return res.status(403).json({
                success: false,
                message: "You are not an active member of this organization",
            });
        }

        const ticket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organizationId,
            },
            include: ticketInclude,
        });

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Ticket fetched successfully",
            data: ticket,
        });

    } catch (error) {
        console.error("Get single ticket error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch ticket",
        });
    }
};

// =====================================================
// 4. UPDATE TICKET
// =====================================================

export const updateTicket = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const {
            organizationId,
            subject,
            description,
            priority,
            category,
            tags,
        } = req.body;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: "Organization ID is required",
            });
        }

        const isMember = await isActiveOrganizationMember(
            req.user.id,
            organizationId
        );

        if (!isMember) {
            return res.status(403).json({
                success: false,
                message: "You are not an active member of this organization",
            });
        }

        const existingTicket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organizationId,
            },
        });

        if (!existingTicket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found",
            });
        }

        const updateData = {};

        if (subject !== undefined) updateData.subject = subject.trim();
        if (description !== undefined) updateData.description = description.trim();
        if (priority !== undefined) updateData.priority = priority;
        if (category !== undefined) updateData.category = category || null;
        if (tags !== undefined) updateData.tags = tags;

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided for update",
            });
        }

        const updatedTicket = await prisma.ticket.update({
            where: { id: ticketId },
            data: updateData,
            include: ticketInclude,
        });

        return res.status(200).json({
            success: true,
            message: "Ticket updated successfully",
            data: updatedTicket,
        });

    } catch (error) {
        console.error("Update ticket error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update ticket",
        });
    }
};

// =====================================================
// 5. ASSIGN TICKET
// =====================================================

export const assignTicket = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const { organizationId, assignedToId } = req.body;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: "Organization ID is required",
            });
        }

        const isMember = await isActiveOrganizationMember(
            req.user.id,
            organizationId
        );

        if (!isMember) {
            return res.status(403).json({
                success: false,
                message: "You are not an active member of this organization",
            });
        }

        const existingTicket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organizationId,
            },
        });

        if (!existingTicket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found",
            });
        }

        // Pass null to unassign a ticket.
        if (assignedToId) {
            const validAssignee = await validateAssignee(
                assignedToId,
                organizationId
            );

            if (!validAssignee) {
                return res.status(400).json({
                    success: false,
                    message: "Assigned user is not an active organization member",
                });
            }
        }

        const updatedTicket = await prisma.ticket.update({
            where: { id: ticketId },
            data: {
                assignedToId: assignedToId || null,
            },
            include: ticketInclude,
        });

        return res.status(200).json({
            success: true,
            message: assignedToId
                ? "Ticket assigned successfully"
                : "Ticket unassigned successfully",
            data: updatedTicket,
        });

    } catch (error) {
        console.error("Assign ticket error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to assign ticket",
        });
    }
};

// =====================================================
// 6. UPDATE TICKET STATUS
// =====================================================

export const updateTicketStatus = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const { organizationId, status } = req.body;

        const allowedStatuses = [
            "OPEN",
            "IN_PROGRESS",
            "PENDING",
            "RESOLVED",
            "CLOSED",
        ];

        if (!organizationId || !status) {
            return res.status(400).json({
                success: false,
                message: "Organization ID and status are required",
            });
        }

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket status",
            });
        }

        const isMember = await isActiveOrganizationMember(
            req.user.id,
            organizationId
        );

        if (!isMember) {
            return res.status(403).json({
                success: false,
                message: "You are not an active member of this organization",
            });
        }

        const existingTicket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organizationId,
            },
        });

        if (!existingTicket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found",
            });
        }

        const updatedTicket = await prisma.ticket.update({
            where: { id: ticketId },
            data: {
                status,
                resolvedAt:
                    status === "RESOLVED"
                        ? existingTicket.resolvedAt || new Date()
                        : status === "CLOSED"
                            ? existingTicket.resolvedAt
                            : null,
                closedAt:
                    status === "CLOSED"
                        ? existingTicket.closedAt || new Date()
                        : null,
            },
            include: ticketInclude,
        });

        return res.status(200).json({
            success: true,
            message: "Ticket status updated successfully",
            data: updatedTicket,
        });

    } catch (error) {
        console.error("Update ticket status error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update ticket status",
        });
    }
};

// =====================================================
// 7. DELETE TICKET
// =====================================================

export const deleteTicket = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: "Organization ID is required",
            });
        }

        const isMember = await isActiveOrganizationMember(
            req.user.id,
            organizationId
        );

        if (!isMember) {
            return res.status(403).json({
                success: false,
                message: "You are not an active member of this organization",
            });
        }

        const existingTicket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organizationId,
            },
        });

        if (!existingTicket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found",
            });
        }

        await prisma.ticket.delete({
            where: { id: ticketId },
        });

        return res.status(200).json({
            success: true,
            message: "Ticket deleted successfully",
        });

    } catch (error) {
        console.error("Delete ticket error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete ticket",
        });
    }
};
