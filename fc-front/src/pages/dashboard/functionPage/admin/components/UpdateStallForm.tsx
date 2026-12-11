import { fetchUsersQueryOptions } from '@/api/adminApi'
import {
  fetchStallTierPricesQueryOptions,
  stallsQueryKey,
  updateStall,
  type StallFormProps,
} from '@/api/stallApi'
import { stallsCollection, useNotificationRows } from '@/db/collections'
import { zodResolver } from '@hookform/resolvers/zod'
import type { StallUserAttributes } from '@server/db/userModel'
import { updateStallSchema } from '@server/lib/sharedType'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form'
import * as z from 'zod/v4'

import { useIsMobile } from '@/hooks/use-mobile'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DateField } from '@/components/ui/date-field'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/components/ui/toast'

/** Rent for the selected tier and size, so the figure follows both fields. */
function PricePreview({
  form,
  tierData,
}: {
  form: UseFormReturn<z.input<typeof updateStallSchema>>
  tierData: { id: number; name: string; price: number }[]
}) {
  const tier = useWatch({ control: form.control, name: 'stallTierNumber' })
  const size = useWatch({ control: form.control, name: 'stallSize' })
  const rate = tierData.find((item) => item.id === tier?.tierId)?.price
  const price = rate ? Number((rate * (Number(size) || 0)).toFixed(2)) : 0

  return (
    <Label htmlFor="stallPrice" className="text-muted-foreground text-xs">
      Price: RM {price}
    </Label>
  )
}

function useTenantOptions(stallNumber: number) {
  const { data: usersData } = useQuery(fetchUsersQueryOptions)
  const { data: appointments } = useNotificationRows()
  const approvedIds = new Set(
    (appointments ?? [])
      .filter(
        (appointment) =>
          appointment.notificationRead === true &&
          appointment.stallNumber === stallNumber,
      )
      .map((appointment) => appointment.userId),
  )
  const users = usersData?.users ?? []
  return {
    approved: users.filter((user) => approvedIds.has(user.id)),
    others: users.filter((user) => !approvedIds.has(user.id)),
  }
}

function StallFormFields({
  form,
  stall,
  handleTierSelect,
  tierData,
}: {
  form: UseFormReturn<z.input<typeof updateStallSchema>>
  stall: StallUserAttributes
  handleTierSelect: (
    value: string,
    field: { onChange: (value: unknown) => void },
  ) => void
  tierData: { id: number; name: string; price: number }[]
}) {
  const tenants = useTenantOptions(stall.stallNumber)
  const rented = useWatch({ control: form.control, name: 'rentStatus' })

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-4">
        <legend className="type-strong mb-3">Stall</legend>
        <FormField
          control={form.control}
          name="stallName"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="select-none">Stall Name</FormLabel>
              <FormControl>
                <Input placeholder="Stall Name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="select-none">Description</FormLabel>
              <FormControl>
                <Input placeholder="Description" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 items-start gap-3">
          <FormField
            control={form.control}
            name="stallSize"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="select-none">Stall Size</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Stall Size"
                    {...field}
                    value={
                      Number.isNaN(field.value) ? '' : String(field.value ?? '')
                    }
                    onChange={(e) => field.onChange(e.target.valueAsNumber)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="stallTierNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="select-none">Stall Tier</FormLabel>
                <FormControl>
                  <div className="space-y-2">
                    <Select
                      value={
                        field.value.tierId
                          ? field.value.tierId.toString()
                          : null
                      }
                      placeholder="Select tier"
                      onValueChange={(value) =>
                        value && handleTierSelect(value, field)
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {tierData.map((tier) => (
                          <SelectItem key={tier.id} value={tier.id.toString()}>
                            {tier.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <PricePreview form={form} tierData={tierData} />
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="stallImage"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="select-none">Stall Image URL</FormLabel>
              <FormControl>
                <Input placeholder="Stall Image URL" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </fieldset>
      <fieldset className="grid gap-4 border-t pt-5">
        <legend className="type-strong mb-3">Lease</legend>
        <FormField
          control={form.control}
          name="rentStatus"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center space-y-0 space-x-3">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </FormControl>
              <FormLabel className="font-normal select-none">
                Rented out
              </FormLabel>
              <FormMessage />
            </FormItem>
          )}
        />
        {rented ? (
          <>
            <FormField
              control={form.control}
              name="stallOwner"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="select-none">Tenant</FormLabel>
                  <FormControl>
                    <Select
                      value={field.value || null}
                      onValueChange={field.onChange}
                      placeholder="Select tenant"
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {tenants.approved.length ? (
                          <SelectGroup>
                            <SelectLabel>
                              Approved for stall {stall.stallNumber}
                            </SelectLabel>
                            {tenants.approved.map((user) => (
                              <SelectItem key={user.id} value={user.email}>
                                {user.name} · {user.email}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ) : null}
                        <SelectGroup>
                          <SelectLabel>All users</SelectLabel>
                          {tenants.others.map((user) => (
                            <SelectItem key={user.id} value={user.email}>
                              {user.name} · {user.email}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 items-start gap-3">
              <FormField
                control={form.control}
                name="startAt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="select-none">Start Date</FormLabel>
                    <DateField
                      value={field.value as Date | string | undefined}
                      onChange={field.onChange}
                      calendarClassName="rounded-md border shadow"
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="endAt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="select-none">End Date</FormLabel>
                    <DateField
                      value={field.value as Date | string | undefined}
                      onChange={field.onChange}
                      calendarClassName="rounded-md border shadow"
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </>
        ) : (
          <p className="type-meta text-muted-foreground">
            Vacant. Saving clears the tenant and lease dates.
          </p>
        )}
      </fieldset>
    </div>
  )
}

export default function UpdateStallForm({
  stall,
  onSubmit,
  setOpenDialog,
}: StallFormProps) {
  const isMobile = useIsMobile()
  const { data: tierQueryData } = useQuery(fetchStallTierPricesQueryOptions)

  const tierData =
    tierQueryData?.map((tier) => ({
      id: tier.tierId,
      name: `Tier ${tier.tierName}`,
      price: tier.tierPrice,
    })) ?? []

  // Fix: Ensure correct Zod type inference and resolver typing for useForm
  const form = useForm<z.input<typeof updateStallSchema>>({
    resolver: zodResolver(updateStallSchema),
    defaultValues: {
      stallNumber: stall.stallNumber ?? 0,
      stallName: stall.stallName ?? '',
      description: stall.description ?? '',
      stallImage: stall.stallImage || undefined,
      stallSize:
        typeof stall.stallSize === 'number'
          ? stall.stallSize
          : Number(stall.stallSize) || 0,
      stallOwner: stall.stallOwnerId?.email ?? '',
      rentStatus: Boolean(stall.rentStatus),
      startAt: stall.startAt ?? undefined,
      endAt: stall.endAt ?? undefined,
      stallTierNumber: {
        tierId: stall.stallTierNumber?.tierId ?? 0,
      },
    },
  })

  // Handle tier selection with proper type updates
  const handleTierSelect = (
    value: string,
    field: { onChange: (value: unknown) => void },
  ) => {
    const selectedTier = tierData.find((tier) => tier.id === Number(value))
    if (selectedTier) {
      field.onChange({
        tierId: selectedTier.id,
        tierName: selectedTier.name,
        tierPrice: selectedTier.price,
      })
    }
  }

  const queryClient = useQueryClient()

  // The stalls collection refetch refreshes the shared query cache the admin
  // tables read from.
  const mutation = useMutation({
    mutationFn: async (values: Parameters<typeof updateStall>[0]) => {
      const updated = await updateStall(values)
      await stallsCollection.utils.refetch()
      return updated
    },
    onError: (error: Error) => {
      console.error('Error updating stall:', error)
      toast.error(`${error}`)
    },
    onSuccess: (data) => {
      toast.success('Stall updated successfully')
      form.reset()
      queryClient.invalidateQueries({ queryKey: stallsQueryKey.all })
      if (onSubmit) onSubmit(data)
      if (setOpenDialog) setOpenDialog(false)
    },
  })

  async function handleSubmit(values: z.input<typeof updateStallSchema>) {
    await mutation.mutateAsync(updateStallSchema.parse(values))
  }

  const formContent = (
    <StallFormFields
      form={form}
      stall={stall}
      handleTierSelect={handleTierSelect}
      tierData={tierData}
    />
  )

  return (
    <div className="flex w-full flex-col px-1 md:px-0">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
          <div className="grid gap-5">
            {isMobile ? (
              <ScrollArea className="max-h-sheet gap-4 overflow-x-auto rounded-md">
                {formContent}
              </ScrollArea>
            ) : (
              formContent
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={mutation.isPending}
            >
              Update Stall
            </Button>
          </div>
        </form>
      </Form>
    </div>
  )
}
